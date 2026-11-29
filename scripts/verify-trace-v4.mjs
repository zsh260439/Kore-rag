/* 链路追踪 v4 复刻验收探针（一次性）：虚拟列表、检索式、动效、真实数据。
 * 用 Node 内置 WebSocket 驱动 headless Edge CDP；不装依赖，不改业务数据。
 * 环境变量：FRONTEND_URL（默认 http://localhost:5173）、CDP_PORT（默认 9223）。
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const evidenceDir = join(root, 'docs', 'evidence', 'ui')
const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:5173'
const CDP_PORT = Number(process.env.CDP_PORT ?? 9223)

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function cdpOnline() {
  try {
    return (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).ok
  } catch {
    return false
  }
}

function launchEdge() {
  const exe = EDGE_CANDIDATES.find((candidate) => existsSync(candidate))
  if (!exe) throw new Error('未找到 Edge 可执行文件')
  return spawn(
    exe,
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--window-size=1440,900',
      'about:blank',
    ],
    { detached: true, stdio: 'ignore' },
  )
}

async function openPageTarget() {
  const created = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?${encodeURIComponent(FRONTEND_URL)}`, {
    method: 'PUT',
  }).then((response) => response.json())
  if (!created.webSocketDebuggerUrl) throw new Error('CDP 未返回页面 WebSocket 地址')
  return created.webSocketDebuggerUrl
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let id = 0
  const pending = new Map()
  const exceptions = []
  const consoleLogs = []

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (typeof message.id === 'number' && pending.has(message.id)) {
      pending.get(message.id)(message)
      pending.delete(message.id)
    }
    if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(
        message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text,
      )
    }
    if (message.method === 'Runtime.consoleAPICalled') {
      consoleLogs.push({ type: message.params.type, args: message.params.args.map((arg) => arg.value) })
    }
  }

  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const mid = ++id
      pending.set(mid, resolve)
      ws.send(JSON.stringify({ id: mid, method, params }))
    })

  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.result?.exceptionDetails) {
      const detail = result.result.exceptionDetails
      throw new Error(detail.exception?.description ?? detail.text)
    }
    return result.result?.result?.value
  }

  const screenshot = async (name) => {
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(evidenceDir, name), Buffer.from(shot.result.data, 'base64'))
  }

  return { ws, send, evaluate, screenshot, exceptions, consoleLogs, close: () => ws.close() }
}

function clickButton(text) {
  return `(() => {
    const match = [...document.querySelectorAll('button')]
      .filter((el) => el.offsetParent !== null)
      .find((el) => el.textContent.trim() === ${JSON.stringify(text)})
    if (!match) return false
    match.click()
    return true
  })()`
}

async function waitFor(condition, timeoutMs = 10000, intervalMs = 250) {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    last = await condition()
    if (last) return last
    await sleep(intervalMs)
  }
  throw new Error('等待条件超时，最后事实：' + JSON.stringify(last))
}

async function main() {
  mkdirSync(evidenceDir, { recursive: true })
  if (!(await cdpOnline())) {
    launchEdge()
    await waitFor(cdpOnline, 8000)
  }

  const client = connect(await openPageTarget())
  await new Promise((resolve) => (client.ws.onopen = resolve))
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  // 等前端首屏真正挂载出主导航，避免 Vite 冷启动时抢跑。
  await waitFor(async () => client.evaluate(clickButton('链路追踪')), 20000)
  const listFacts = await waitFor(async () =>
    client.evaluate(`(() => {
      const aside = document.querySelector('aside[aria-label="运行列表"]')
      const scroll = aside?.querySelector('.runlist')
      if (!aside || !scroll) return null
      const rendered = scroll.querySelectorAll('.runlist .run').length
      const counts = [...aside.querySelectorAll('.rf .c')].map((el) => Number(el.textContent ?? 0))
      const source = Math.max(...counts)
      const okPill = [...aside.querySelectorAll('.rf')].find((el) => el.textContent.includes('成功'))
      return rendered > 0 ? {
        rendered,
        total: source,
        okCount: Number(okPill?.querySelector('.c')?.textContent ?? -1),
        scrollHeight: scroll.scrollHeight,
        clientHeight: scroll.clientHeight,
        virtual: rendered < source,
        firstTitle: scroll.querySelector('.run .ttl')?.textContent ?? '',
      } : null
    })()`),
  )

  await client.screenshot('trace-v4-list.png')

  const defaultSelection = await client.evaluate(`(() => {
    const aside = document.querySelector('aside[aria-label="运行列表"]')
    const first = aside.querySelector('.runlist .run')?.dataset.runId ?? null
    const current = aside.querySelector('.runlist .run[aria-current="true"]')?.dataset.runId ?? null
    const header = document.querySelector('.tr-id')?.textContent?.trim() ?? ''
    const rerun = [...document.querySelectorAll('.tr-acts button')].find((el) => el.textContent.includes('重跑'))
    const box = rerun?.getBoundingClientRect()
    const main = document.querySelector('.rd-main')?.getBoundingClientRect()
    return {
      first,
      current,
      header,
      rerunLabel: rerun?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
      rerunVisible: Boolean(box && main && box.width > 0 && box.right <= main.right + 1),
      actionLabels: [...document.querySelectorAll('.tr-acts button')].map((el) => el.textContent.trim()),
    }
  })()`)

  const scrolled = await client.evaluate(`(() => {
    const scroll = document.querySelector('aside[aria-label="运行列表"] .runlist')
    scroll.scrollTop = 800
    scroll.dispatchEvent(new Event('scroll'))
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const first = scroll.querySelector('.run .ttl')?.textContent ?? ''
      resolve({ first, rendered: scroll.querySelectorAll('.run').length, scrollTop: scroll.scrollTop })
    })))
  })()`)

  const search = async (text) => {
    await client.evaluate(`(() => {
      const input = document.querySelector('aside[aria-label="运行列表"] input')
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(input, ${JSON.stringify(text)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await sleep(450)
    return client.evaluate(`(() => {
      const aside = document.querySelector('aside[aria-label="运行列表"]')
      // .search-hint 渲染的是 visibleRows.length / rows.length，即筛选后的真实总数，
      // 不是虚拟列表当前渲染的 DOM 行数。
      const hintMatch = (aside.querySelector('.search-hint')?.textContent ?? '').match(/(\\d+)\\s*\\/\\s*(\\d+)/)
      return {
        rows: aside.querySelectorAll('.runlist .run').length,
        matched: hintMatch ? Number(hintMatch[1]) : null,
        source: hintMatch ? Number(hintMatch[2]) : null,
        hint: aside.querySelector('.search-hint')?.textContent.trim() ?? '',
        timestamps: [...aside.querySelectorAll('.runlist .run')].slice(0, 3).map((el) => el.querySelector('.l1 span:last-child')?.textContent ?? ''),
        titles: [...aside.querySelectorAll('.runlist .run .ttl')].slice(0, 3).map((el) => el.textContent),
      }
    })()`)
  }

  const statusSearch = await search('status:ok')
  const modelSearch = await search('model:deepseek 处置')
  const unknownSearch = await search('unknown:x')
  await search('')

  await client.evaluate(`document.querySelector('aside[aria-label="运行列表"] .runlist .run').click()`)
  const detailFacts = await waitFor(async () =>
    client.evaluate(`(() => {
      const main = document.querySelector('.rd-main')
      if (!main || !document.querySelector('.insp')) return null
      return {
        metricValues: [...main.querySelectorAll('.mx-i .v')].map((el) => el.textContent.trim()),
        animating: document.querySelectorAll('.trace-enter, .tl-enter, .hit-enter').length,
        timelineRows: main.querySelectorAll('.tl-row, .tl-sub').length,
        hits: main.querySelectorAll('.hit-row').length,
        hasShare: Boolean(main.querySelector('.share-seg')),
        animName: getComputedStyle(main.querySelector('.trace-enter')).animationName,
        duration: getComputedStyle(main.querySelector('.trace-enter')).animationDuration,
      }
    })()`),
  )

  await sleep(600)
  const settledMetrics = await client.evaluate(`[...document.querySelectorAll('.mx-i .v')].map((el) => el.textContent.trim())`)

  // 指标滚动动效：headless 后台页会节流 rAF，导致动画在一帧内走完。
  // 这里接管 rAF，按确定的时间戳逐帧驱动，采样「动画中」与「收敛后」两组值。
  const motionFacts = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('aside[aria-label="运行列表"] .runlist .run')]
    const target = rows.find((el) => el.getAttribute('aria-current') !== 'true')
    if (!target) return Promise.resolve({ error: '列表不足两条 run，无法采样动效' })
    const targetId = target.dataset.runId
    const queued = []
    const realRaf = window.requestAnimationFrame
    window.requestAnimationFrame = (cb) => { queued.push(cb); return queued.length }
    target.click()
    const read = () => [...document.querySelectorAll('.mx-i .v')].map((el) => el.textContent.trim())
    const waitDetail = (deadline) => new Promise((resolve) => {
      const tick = () => {
        if (document.querySelector('.tr-id')?.textContent.trim() === targetId) return resolve(true)
        if (Date.now() > deadline) return resolve(false)
        setTimeout(tick, 30)
      }
      tick()
    })
    return waitDetail(Date.now() + 8000).then((loaded) => {
      if (!loaded) { window.requestAnimationFrame = realRaf; return { error: '切换 run 后详情未加载：' + targetId } }
      const start = performance.now()
      const first = queued.shift()
      if (!first) { window.requestAnimationFrame = realRaf; return { error: '未排入指标动画帧' } }
      first(start + 120)
      return new Promise((resolve) => setTimeout(() => {
        const mid = read()
        const second = queued.shift()
        if (second) second(start + 100000)
        setTimeout(() => {
          const late = read()
          window.requestAnimationFrame = realRaf
          resolve({ mid, late })
        }, 60)
      }, 60))
    })
  })()`)
  if (motionFacts === undefined || motionFacts.error !== undefined) {
    throw new Error('指标动效探针失败：' + JSON.stringify(motionFacts))
  }
  await client.screenshot('trace-v4-detail.png')

  const tipFacts = await client.evaluate(`(() => {
    const row = document.querySelector('.tl-row')
    row.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }))
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const tip = document.querySelector('.tl-tip')
      resolve(tip ? { text: tip.textContent.replace(/\\s+/g, ' ').trim(), visible: getComputedStyle(tip).opacity } : null)
    })))
  })()`)
  await client.evaluate(`document.querySelector('.tl-row').dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }))`)

  const keyboardFacts = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.tl-row, .tl-sub')]
    const first = rows[0]
    first.focus()
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const selected = () => document.querySelector('.tl-row.bg-soft, .tl-sub.bg-soft')?.dataset.spanKey
    return (async () => {
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
      await frame()
      const afterDown = selected()
      document.querySelector('.tl-row.bg-soft, .tl-sub.bg-soft')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
      await frame()
      const afterSecondDown = selected()
      const listRow = document.querySelector('aside[aria-label="运行列表"] .runlist .run')
      listRow.focus()
      listRow.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
      await frame()
      return { rows: rows.length, afterDown, afterSecondDown, focusedRun: document.activeElement?.dataset?.runId ?? null }
    })()
  })()`)

  await client.screenshot('trace-v4-keyboard.png')

  const failureFacts = await client.evaluate(`(() => {
    const aside = document.querySelector('aside[aria-label="运行列表"]')
    const fail = [...aside.querySelectorAll('.rf')].find((el) => el.textContent.includes('失败'))
    if (!fail) throw new Error('未找到「失败」筛选 pill')
    const rawCount = fail.querySelector('.c')?.textContent?.trim() ?? ''
    if (!/^\\d+$/.test(rawCount)) throw new Error('失败 pill 计数无法解析：' + rawCount)
    const pillCount = Number(rawCount)
    fail.click()
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const row = aside.querySelector('.runlist .run')
      if (!row) {
        resolve({ pillCount, available: false, emptyHint: aside.querySelector('.runlist-empty')?.textContent.trim() ?? '', title: '', runId: '', selectedSpan: null, inspector: '', runError: '', hasError: false })
        return
      }
      const title = row?.querySelector('.ttl')?.textContent ?? ''
      const runId = row?.querySelector('.id')?.textContent ?? ''
      row?.click()
      requestAnimationFrame(() => requestAnimationFrame(() => {
        resolve({
          pillCount,
          available: true,
          title,
          runId,
          selectedSpan: document.querySelector('.tl-row.bg-soft, .tl-sub.bg-soft')?.dataset.spanKey ?? null,
          inspector: document.querySelector('.insp-h .t')?.textContent.replace(/\\s+/g, ' ').trim() ?? '',
          runError: [...document.querySelectorAll('.insp .i-sec h4')]
            .map((el) => el.textContent.replace(/\\s+/g, ' ').trim())
            .find((text) => text.startsWith('运行级错误')) ?? '',
          hasError: Boolean(document.querySelector('.erbar')),
        })
      }))
    })))
  })()`)
  await client.screenshot('trace-v4-failure.png')

  const rerunFacts = await client.evaluate(`(async () => {
    const aside = document.querySelector('aside[aria-label="运行列表"]')
    const all = [...aside.querySelectorAll('.rf')].find((el) => el.textContent.includes('全部'))
    if (!all) return { error: '未找到「全部」筛选 pill' }
    all.click()
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const before = document.querySelector('.tr-id')?.textContent?.trim() ?? ''
    const button = [...document.querySelectorAll('.tr-acts button')].find((el) => el.textContent.includes('重跑'))
    if (!button) return { error: '未找到重跑按钮', before }
    button.click()
    const deadline = Date.now() + 12000
    let running = false
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 400))
      running = running || document.body.innerText.includes('链路执行中')
      const after = document.querySelector('.tr-id')?.textContent?.trim() ?? ''
      if (after !== '' && after !== before) {
        return { before, after, running, toast: document.body.innerText.includes('已发起重跑') }
      }
    }
    return { before, after: '', running, toast: document.body.innerText.includes('已发起重跑') }
  })()`)

  if (rerunFacts === undefined || rerunFacts.error !== undefined) {
    throw new Error('重跑探针失败：' + JSON.stringify(rerunFacts))
  }

  if (client.exceptions.length > 0) {
    throw new Error('页面异常：\n' + client.exceptions.join('\n---\n'))
  }

  const record = {
    capturedAt: new Date().toISOString(),
    scope: '链路追踪 v4 复刻：虚拟列表 / 语义标题 / 多条件检索 / 进入动效 / 键盘导航 / 失败定位',
    listFacts,
    defaultSelection,
    scrolled,
    statusSearch,
    modelSearch,
    unknownSearch,
    detailFacts,
    settledMetrics,
    motionFacts,
    tipFacts,
    keyboardFacts,
    failureFacts,
    rerunFacts,
    consoleErrors: client.consoleLogs.filter((log) => log.type === 'error'),
  }

  // 验收必须是可失败的断言，不能只打印事实。
  const failures = []
  const check = (condition, message) => {
    if (!condition) failures.push(message)
  }
  check(listFacts.virtual === true, '虚拟列表未生效：渲染行数不小于总数')
  check(defaultSelection.first !== null, '列表首行为空')
  check(defaultSelection.first === defaultSelection.current, '进入页面未默认选中第一条 run')
  check(defaultSelection.header === defaultSelection.first, '详情头与选中 run 不一致')
  check(defaultSelection.rerunVisible === true, '重跑按钮不可见（被裁切）')
  check(defaultSelection.actionLabels.join('/') === '复制 ID/JSON/重跑', '详情头动作不是 复制 ID / JSON / 重跑')
  check(scrolled.first !== listFacts.firstTitle, '滚动后首行未变化，虚拟列表可能未复用')
  // status:ok 命中数应等于「成功」pill 的真实计数（库内可能全部为 ok，此时等于总数是正确的）。
  check(
    statusSearch.matched !== null && statusSearch.matched === listFacts.okCount,
    `status:ok 命中数与成功计数不一致：${statusSearch.matched} vs ${listFacts.okCount}`,
  )
  check(modelSearch.matched !== null && modelSearch.matched < modelSearch.source, 'model:deepseek 筛选未生效')
  check(unknownSearch.rows === 0, '未知限定未被过滤为 0')
  check(unknownSearch.matched === 0, '未知限定筛选总数不为 0')
  check(detailFacts.timelineRows > 0, '时间线无阶段行')
  check(detailFacts.hasShare === true, '耗时构成条缺失')
  check(detailFacts.animating > 0, '进入动效类未挂到任何节点')
  check(detailFacts.animName !== 'none' && detailFacts.duration !== '0s', '进入动效未生效')
  check(
    motionFacts.mid.some((value, index) => value !== motionFacts.late[index]),
    `指标未从 0 滚动到真实值：mid=${JSON.stringify(motionFacts.mid)} late=${JSON.stringify(motionFacts.late)}`,
  )
  check(tipFacts !== null && tipFacts.visible === '1', 'span 浮层未显示')
  check(keyboardFacts.afterDown !== null && keyboardFacts.afterDown !== keyboardFacts.afterSecondDown, '时间线键盘导航未移动')
  check(keyboardFacts.focusedRun !== null, '列表键盘导航未聚焦到 run')
  check(rerunFacts.after !== '' && rerunFacts.after !== rerunFacts.before, '重跑未产生新 runId')
  check(record.consoleErrors.length === 0, `页面存在 ${record.consoleErrors.length} 条 console error`)
  // 失败定位依赖真实失败 run；没有数据时必须显式跳过，不能伪装成通过。
  if (failureFacts.pillCount === 0) {
    console.log('[SKIP] 当前库无失败 run，失败定位断言未执行')
    // 无失败数据时仍要断言筛选行为正确：失败筛选必须给出空态而不是残留其它行。
    check(failureFacts.available === false, '失败计数为 0 却筛选出了 run')
    check(failureFacts.emptyHint.includes('没有匹配'), `失败筛选空态文案异常：${failureFacts.emptyHint}`)
  } else {
    check(failureFacts.available === true, '有失败 run 但筛选结果为空')
    check(failureFacts.hasError === true, '失败 run 未渲染运行级错误条')
    check(failureFacts.selectedSpan !== null, '失败 run 未自动定位到 span')
  }

  writeFileSync(join(evidenceDir, 'trace-v4-acceptance.json'), JSON.stringify(record, null, 2))
  console.log(JSON.stringify(record, null, 2))
  client.close()

  if (failures.length > 0) {
    throw new Error('验收断言失败：\n- ' + failures.join('\n- '))
  }
  process.exit(0)
}

main().catch((error) => {
  console.error('链路追踪 v4 验收失败：', error)
  process.exit(1)
})
