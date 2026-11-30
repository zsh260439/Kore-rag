/* 链路追踪 v4 复刻验收探针（一次性）：虚拟列表、检索式、动效、真实数据。
 * 用 Node 内置 WebSocket 驱动 headless Edge CDP；不装依赖，不改业务数据。
 * 环境变量：FRONTEND_URL（默认 http://localhost:5183）、CDP_PORT（默认 9224）、
 * API_BASE（默认 http://localhost:3101，用于挑一条确定有命中片段的 run）、
 * ALLOW_NO_FAILED_RUN（库内无失败 run 时须显式置 1，否则失败定位断言判为未覆盖）、
 * ALLOW_EVAL_CASE_UNAVAILABLE（eval 详情不可用时须显式置 1 跳过来源条段，否则判失败）。
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const evidenceDir = join(root, 'docs', 'evidence', 'ui')
const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:5183'
const CDP_PORT = Number(process.env.CDP_PORT ?? 9224)
const API_BASE = process.env.API_BASE ?? 'http://localhost:3101'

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
        firstRunId: scroll.querySelector('.run')?.dataset.runId ?? '',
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
      resolve({
        first,
        firstRunId: scroll.querySelector('.run')?.dataset.runId ?? '',
        rendered: scroll.querySelectorAll('.run').length,
        scrollTop: scroll.scrollTop,
      })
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
        headMeta: main.querySelector('.tr-meta')?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
        headModel: main.querySelector('[data-trace-model]')?.textContent?.trim() ?? '',
        headStarted: main.querySelector('.tr-meta .whitespace-nowrap')?.textContent?.trim() ?? '',
        runId: main.querySelector('.tr-id')?.textContent?.trim() ?? '',
        retrievalRows: [...main.querySelectorAll('[data-trace-retrieval] .iv')].map((el) =>
          el.textContent.replace(/\\s+/g, ' ').trim(),
        ),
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

  // 用真实 API 找一条确定有命中片段的 ok run，再在页面里按 id 定位。
  const runListResponse = await fetch(`${API_BASE}/api/runs`).then((response) => response.json())
  if (!Array.isArray(runListResponse.runs)) throw new Error(`无法读取运行列表：${API_BASE}/api/runs`)
  let targetRunId = null
  let targetHit = null
  for (const row of runListResponse.runs.filter((item) => item.status === 'ok').slice(0, 30)) {
    const detail = await fetch(`${API_BASE}/api/runs/${encodeURIComponent(row.runId)}`).then((response) =>
      response.json(),
    )
    const hits = detail.payload?.hits ?? []
    if (hits.length > 0 && hits.some((hit) => hit.kept === false)) {
      targetRunId = row.runId
      targetHit = hits[0]
      break
    }
  }
  if (targetRunId === null) throw new Error('没有找到同时包含保留 / 未保留片段的 ok run，无法验收证据原文与灰化')

  const expectedScoreValue =
    targetHit.ce !== null && targetHit.ce !== undefined ? targetHit.ce : targetHit.rrf
  const expected = {
    text: String(targetHit.text ?? ''),
    normalizedText: String(targetHit.text ?? '').replace(/\s+/g, ' ').trim(),
    doc: String(targetHit.doc ?? ''),
    documentId: String(targetHit.documentId ?? ''),
    revisionId: String(targetHit.revisionId ?? ''),
    chunkId: String(targetHit.chunkId ?? ''),
    scoreText:
      expectedScoreValue === null || expectedScoreValue === undefined
        ? '—'
        : Number(expectedScoreValue).toFixed(2),
  }

  await client.evaluate(`(() => {
    const input = document.querySelector('aside[aria-label="运行列表"] input')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(`id:${targetRunId}`)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await sleep(450)
  await client.evaluate(`document.querySelector('[data-run-id=${JSON.stringify(targetRunId)}]')?.click()`)
  await waitFor(
    async () =>
      client.evaluate(`document.querySelector('.tr-id')?.textContent?.trim() === ${JSON.stringify(targetRunId)}`),
    8000,
  )
  await waitFor(async () => client.evaluate(`document.querySelectorAll('.hit-row').length > 0`), 8000)

  const evidenceFacts = await client.evaluate(`(() => {
    const expected = ${JSON.stringify(expected)}
    const rows = [...document.querySelectorAll('.hit-row')]
    const dropped = rows.filter((row) => row.classList.contains('hit-off'))
    const first = rows[0]
    if (!first) return { error: '没有命中片段，无法验收证据原文' }
    try {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => { window.__traceCopied = text } },
      })
    } catch {
      // 不允许覆盖时退回真实剪贴板，下面的断言按实际结果判定。
    }
    first.click()
    // 等行入场动画（约 0.5s）与弹层 zoom-in（0.2s）收敛后再量，避免量到动画中间值。
    return new Promise((resolve) => setTimeout(() => {
      const sheet = document.querySelector('[data-trace-evidence]')
      if (!sheet) return resolve({ error: '点击片段后未出现证据原文' })
      const copy = [...sheet.querySelectorAll('button')].find((b) => b.textContent.trim() === '复制片段')
      const open = [...sheet.querySelectorAll('button')].find((b) => b.textContent.trim() === '在文档中打开')
      copy?.click()
      setTimeout(() => {
        const box = sheet.getBoundingClientRect()
        const mask = document.querySelector('[data-slot="dialog-overlay"]')
        const droppedStyle = dropped[0] ? getComputedStyle(dropped[0]) : null
        const bodyEl = sheet.querySelector('[data-trace-evidence-body]')
        const footEl = sheet.querySelector('footer')
        const originalBody = bodyEl.innerHTML
        // 真实片段可能不够长；临时塞长文验证正文区可滚动、底部动作不被挤出，再还原。
        bodyEl.textContent = '长文'.repeat(2000)
        const longBox = sheet.getBoundingClientRect()
        const bodyScrollable = bodyEl.scrollHeight > bodyEl.clientHeight
        const footerVisible = footEl.getBoundingClientRect().bottom <= longBox.bottom + 1
        bodyEl.innerHTML = originalBody
        resolve({
          rowCount: rows.length,
          droppedCount: dropped.length,
          droppedOpacity: droppedStyle?.opacity ?? null,
          droppedBackground: droppedStyle?.backgroundColor ?? null,
          sheetWidth: Math.round(box.width),
          sheetRadius: getComputedStyle(sheet).borderRadius,
          sheetText: sheet.textContent.replace(/\\s+/g, ' ').trim(),
          maskBackground: mask ? getComputedStyle(mask).backgroundColor : null,
          maskBackdrop: mask ? getComputedStyle(mask).backdropFilter : null,
          maskLeft: mask ? getComputedStyle(mask).left : null,
          headPadding: getComputedStyle(sheet.querySelector('header')).padding,
          bodyPadding: getComputedStyle(sheet.querySelector('[data-trace-evidence-body]')).padding,
          footPadding: getComputedStyle(sheet.querySelector('footer')).padding,
          bodyScrollable,
          footerVisible,
          titleFontSize: getComputedStyle(sheet.querySelector('h2')).fontSize,
          titleFontWeight: getComputedStyle(sheet.querySelector('h2')).fontWeight,
          hasCopy: copy !== undefined,
          copyEnabled: copy ? !copy.disabled : false,
          copiedText: window.__traceCopied ?? null,
          copyToast: document.body.innerText.includes('片段已复制'),
          hasOpen: open !== undefined,
          hasOpenData: open?.hasAttribute('data-trace-open-document') ?? false,
          highlightTexts: [...sheet.querySelectorAll('[data-trace-evidence-text] mark')].map((el) => el.textContent),
          highlightBackground: (() => {
            const mark = sheet.querySelector('[data-trace-evidence-text] mark')
            return mark ? getComputedStyle(mark).backgroundColor : null
          })(),
          locateBackground: (() => {
            const mark = sheet.querySelector('[data-trace-evidence-locate] mark')
            return mark ? getComputedStyle(mark).backgroundColor : null
          })(),
          openDisabled: open ? open.disabled : null,
          openTitle: open?.title ?? '',
          chunkChipText: sheet.querySelector('[data-trace-evidence-chunk]')?.textContent?.trim() ?? '',
          locateMarks: [...sheet.querySelectorAll('[data-trace-evidence-locate] mark')].map((el) =>
            el.textContent.trim(),
          ),
        })
      }, 250)
    }, 700))
  })()`)
  if (evidenceFacts === undefined || evidenceFacts.error !== undefined) {
    throw new Error('证据原文探针失败：' + JSON.stringify(evidenceFacts))
  }

  // 「在文档中打开」端到端：点击后必须切到知识库，并按真实 chunkId 落到该文档的同一分块。
  // 若当前库没有该文档，应用必须给出诚实提示并停在原页，不能静默无反应。
  const openFacts = await client.evaluate(`(() => {
    const button = document.querySelector('[data-trace-open-document]')
    if (!button) return { error: '未找到文档入口按钮' }
    button.click()
    const deadline = Date.now() + 15000
    return new Promise((resolve) => {
      const tick = () => {
        const chunk = document.getElementById(${JSON.stringify(`chunk-${targetHit.chunkId}`)})
        const dialog = document.querySelector('.cdialog')
        if (chunk) {
          return resolve({
            landed: true,
            chunkText: chunk.textContent.replace(/\\s+/g, ' ').trim().slice(0, 80),
            dialogTitle: dialog?.querySelector('b')?.textContent?.trim() ?? '',
          })
        }
        const text = document.body.innerText
        if (text.includes('无法定位该文档所属的知识库')) {
          return resolve({ landed: false, honestNotice: '无法定位该文档所属的知识库' })
        }
        if (Date.now() > deadline) {
          return resolve({
            landed: false,
            bodyText: text.replace(/\\s+/g, ' ').trim().slice(0, 200),
          })
        }
        setTimeout(tick, 120)
      }
      tick()
    })
  })()`)
  if (openFacts === undefined || openFacts.error !== undefined) {
    throw new Error('文档跳转探针失败：' + JSON.stringify(openFacts))
  }

  // 落地成功时应用已切到知识库，TraceConsole 被卸载；后续探针必须先切回链路追踪并重新选中同一 run。
  if (openFacts.landed === true) {
    await waitFor(async () => client.evaluate(clickButton('链路追踪')), 10000)
    await waitFor(async () => client.evaluate(`document.querySelectorAll('aside[aria-label="运行列表"] .runlist .run').length > 0`), 10000)
    await client.evaluate(`(() => {
      const input = document.querySelector('aside[aria-label="运行列表"] input')
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(input, ${JSON.stringify(`id:${targetRunId}`)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
    await sleep(450)
    await client.evaluate(`document.querySelector('[data-run-id=${JSON.stringify(targetRunId)}]')?.click()`)
    await waitFor(
      async () =>
        client.evaluate(`document.querySelector('.tr-id')?.textContent?.trim() === ${JSON.stringify(targetRunId)}`),
      8000,
    )
  }

  await client.evaluate(`document.querySelector('[aria-label="关闭"]')?.click()`)
  await sleep(300)
  await client.evaluate(`(() => {
    const input = document.querySelector('aside[aria-label="运行列表"] input')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await sleep(300)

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

  // 评测 Case → 链路追踪：来源条必须带真实 Case 字段，并落到该 Case 的 run，返回后回到原 Case。
  // 该段依赖 eval lane 的 Case 详情；数据 / 接口不可用时须显式设置 ALLOW_EVAL_CASE_UNAVAILABLE=1 跳过，
  // 不能把「没验证」当成通过。
  let caseQuestion = null
  let evalCtxFacts = null
  let backFacts = null
  let backToCase = false
  let evalProbe = 'executed'

  evalBlock: {
  await client.evaluate(`(() => {
    const item = [...document.querySelectorAll('nav[aria-label="工作台"] button')]
      .find((node) => node.getAttribute('aria-label') === '评测台' || node.textContent.includes('评测台'))
    item?.click()
  })()`)
  await waitFor(async () => client.evaluate(`Boolean(document.querySelector('[data-eval-page]'))`), 15000)
  await client.evaluate(`(() => {
    const group = [...document.querySelectorAll('nav[aria-label="评测台导航"] button')]
      .find((node) => node.textContent.trim() === '评测')
    group?.click()
  })()`)
  await sleep(400)
  await client.evaluate(`(() => {
    const tab = [...document.querySelectorAll('[role=tab]')].find((node) => node.textContent.trim().startsWith('Case 审查'))
    tab?.click()
  })()`)
  await waitFor(async () => client.evaluate(`Boolean(document.querySelector('[data-eval-page=case]'))`), 15000)

  const heading = await waitFor(
    async () =>
      client.evaluate(`document.querySelector('[data-eval-page=case] h2')?.textContent?.trim() ?? null`),
    4000,
  ).catch(() => null)
  if (heading === null) {
    if (process.env.ALLOW_EVAL_CASE_UNAVAILABLE !== '1') {
      throw new Error(
        '评测 Case 详情未渲染（eval 数据 / 接口不可用）；确认与 trace 无关后可设置 ALLOW_EVAL_CASE_UNAVAILABLE=1 跳过该段',
      )
    }
    evalProbe = 'skipped-case-detail-unavailable'
    break evalBlock
  }
  caseQuestion = heading

  // 只有存在真实 runId 的 Case 才渲染入口；当前评测数据全为未判定（runId=null），入口本就不应出现。
  const openedTrace = await client.evaluate(clickButton('在链路追踪中查看'))
  if (!openedTrace) {
    const hasRunCase = await fetch(`${API_BASE}/api/eval/cases`)
      .then((response) => response.json())
      .then(async (body) => {
        for (const row of (body.cases ?? []).slice(0, 12)) {
          const detail = await fetch(`${API_BASE}/api/eval/cases/${encodeURIComponent(row.id)}`).then((r) => r.json())
          if (detail.runId) return true
        }
        return false
      })
    if (hasRunCase) throw new Error('Case 存在真实 runId，但页面未渲染「在链路追踪中查看」')
    if (process.env.ALLOW_EVAL_CASE_UNAVAILABLE !== '1') {
      throw new Error('评测数据没有带 runId 的 Case，来源条段未覆盖；确认与 trace 无关后可设置 ALLOW_EVAL_CASE_UNAVAILABLE=1 跳过')
    }
    evalProbe = 'skipped-no-case-with-run'
    break evalBlock
  }

  // 列表加载完成后才可能定位到 run 或给出「没有找到」空态，不能刚看到来源条就取样。
  evalCtxFacts = await waitFor(async () =>
    client.evaluate(`(() => {
      const bar = document.querySelector('[data-trace-eval-context]')
      if (!bar) return null
      const question = document.querySelector('.tr-q')?.textContent?.trim() ?? ''
      const missingBar = document.querySelector('[data-trace-eval-missing]')
      const missingText = missingBar?.textContent?.replace(/\\s+/g, ' ').trim() ?? ''
      const settled = question !== '' || missingBar !== null
      if (!settled) return null
      const style = getComputedStyle(bar)
      const button = bar.querySelector('button')
      const barBox = bar.getBoundingClientRect()
      const buttonBox = button?.getBoundingClientRect()
      const barStyle = getComputedStyle(bar)
      const rightGap = buttonBox ? barBox.right - parseFloat(barStyle.paddingRight) - buttonBox.right : null
      return {
        text: bar.textContent.replace(/\\s+/g, ' ').trim(),
        buttonLabel: button?.textContent.trim() ?? '',
        hasChartIcon: Boolean(bar.querySelector('svg')),
        background: style.backgroundColor,
        padding: style.padding,
        fontSize: style.fontSize,
        buttonRadius: button ? getComputedStyle(button).borderRadius : '',
        buttonHeight: button ? getComputedStyle(button).height : '',
        rightGap,
        detailQuestion: question,
        missingHint: missingText,
        runRowsClickable: document.querySelectorAll('.runlist .run').length,
      }
    })()`),
  )

  backToCase = await client.evaluate(clickButton('返回 Case 审查'))
  backFacts = await waitFor(async () =>
    client.evaluate(`(() => {
      const page = document.querySelector('[data-eval-page=case]')
      if (!page) return null
      return {
        onCasePage: true,
        heading: page.querySelector('h2')?.textContent?.trim() ?? '',
        activeRow: page.querySelector('[aria-current="true"]')?.textContent?.trim() ?? '',
      }
    })()`),
  )
  }

  const evalExceptions = client.exceptions.filter((entry) => entry.includes('/components/console/eval/'))
  const otherExceptions = client.exceptions.filter((entry) => !entry.includes('/components/console/eval/'))
  if (otherExceptions.length > 0) {
    throw new Error('页面异常：\n' + otherExceptions.join('\n---\n'))
  }
  if (evalProbe === 'executed' && evalExceptions.length > 0) {
    throw new Error('评测台页面异常：\n' + evalExceptions.join('\n---\n'))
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
    evidenceFacts,
    openFacts,
    tipFacts,
    keyboardFacts,
    failureFacts,
    rerunFacts,
    evalCtxFacts,
    backFacts,
    evalProbe,
    evalExceptions,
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
  check(scrolled.firstRunId !== listFacts.firstRunId, '滚动后首行 runId 未变化，虚拟列表可能未复用')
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
  check(
    !detailFacts.headMeta.includes('local-user') && !detailFacts.headMeta.includes('Kore-Rag'),
    `详情头仍有占位用户名 / 工作区小字：${detailFacts.headMeta}`,
  )
  // 头部必须带真实 model：与详情接口的 trace.model 对齐，而不是只靠「不含占位词」的空断言。
  const detailModel = await fetch(`${API_BASE}/api/runs/${encodeURIComponent(detailFacts.runId)}`)
    .then((response) => response.json())
    .then((body) => body.payload?.trace?.model ?? null)
  // model 为 null 时页面也渲染「—」，直接比对会退化成「—」对「—」；必须要求真实模型值。
  check(
    detailModel !== null && detailFacts.headModel === detailModel,
    `详情头未展示真实 model：${detailFacts.headModel}（接口值 ${detailModel ?? 'null'}）`,
  )
  // 模型与时间不能互相掩护：时间缺失时仍必须证明 model 节点是真实值。
  check(
    detailFacts.headStarted !== '' && detailFacts.headStarted !== '—',
    `详情头缺少真实开始时间：${detailFacts.headStarted}`,
  )
  check(
    detailFacts.retrievalRows.some((row) => row.includes('检索耗时')) &&
      detailFacts.retrievalRows.some((row) => row.includes('BM25 命中')) &&
      detailFacts.retrievalRows.some((row) => row.includes('向量命中')) &&
      detailFacts.retrievalRows.some((row) => row.includes('去重')) &&
      detailFacts.retrievalRows.some((row) => row.includes('预算淘汰')),
    `大屏未展示真实检索明细：${JSON.stringify(detailFacts.retrievalRows)}`,
  )
  check(
    detailFacts.retrievalRows.some((row) => /检索耗时\d+ms/.test(row)),
    `检索耗时未取到真实毫秒值：${JSON.stringify(detailFacts.retrievalRows)}`,
  )
  check(detailFacts.animating > 0, '进入动效类未挂到任何节点')
  check(detailFacts.animName !== 'none' && detailFacts.duration !== '0s', '进入动效未生效')
  check(
    motionFacts.mid.some((value, index) => value !== motionFacts.late[index]),
    `指标未从 0 滚动到真实值：mid=${JSON.stringify(motionFacts.mid)} late=${JSON.stringify(motionFacts.late)}`,
  )
  check(evidenceFacts.droppedCount > 0, '没有未保留片段，灰色底纹未覆盖')
  check(evidenceFacts.droppedOpacity === '0.62', `未保留片段透明度与基准不符：${evidenceFacts.droppedOpacity}`)
  check(
    evidenceFacts.droppedBackground === 'rgba(32, 42, 48, 0.043)',
    `未保留片段灰色底纹与 --color-tint 不符：${evidenceFacts.droppedBackground}`,
  )
  check(Math.abs(evidenceFacts.sheetWidth - 688) <= 1, `证据原文宽度与基准不符：${evidenceFacts.sheetWidth}`)
  check(evidenceFacts.sheetRadius === '16px 16px 0px 0px', `证据原文圆角与基准不符：${evidenceFacts.sheetRadius}`)
  check(evidenceFacts.maskBackground === 'rgba(32, 42, 48, 0.32)', `遮罩颜色与基准不符：${evidenceFacts.maskBackground}`)
  check(evidenceFacts.maskBackdrop === 'blur(2px)', `遮罩模糊与基准不符：${evidenceFacts.maskBackdrop}`)
  check(evidenceFacts.maskLeft === '56px', `遮罩左缩进与基准不符：${evidenceFacts.maskLeft}`)
  check(evidenceFacts.headPadding === '16px 20px 12px', `头部内边距与基准不符：${evidenceFacts.headPadding}`)
  check(evidenceFacts.bodyPadding === '18px 20px', `正文内边距与基准不符：${evidenceFacts.bodyPadding}`)
  check(evidenceFacts.footPadding === '12px 20px', `底部内边距与基准不符：${evidenceFacts.footPadding}`)
  check(evidenceFacts.bodyScrollable === true, '长正文未在证据区内滚动')
  check(evidenceFacts.footerVisible === true, '长正文把底部动作挤出可视区')
  check(
    evidenceFacts.titleFontSize === '15px' && evidenceFacts.titleFontWeight === '650',
    `标题字号 / 字重与基准不符：${evidenceFacts.titleFontSize} / ${evidenceFacts.titleFontWeight}`,
  )
  check(evidenceFacts.sheetText.includes('证据原文'), '证据原文标题缺失')
  check(evidenceFacts.sheetText.includes(expected.doc), `证据原文缺少真实文档名：${expected.doc}`)
  check(
    evidenceFacts.sheetText.includes(`score ${expected.scoreText}`),
    `证据原文 score 与真实数据不符：${expected.scoreText}`,
  )
  check(
    evidenceFacts.sheetText.includes(`document ${expected.documentId} · revision ${expected.revisionId}`),
    '证据原文缺少真实 document / revision 标识',
  )
  check(evidenceFacts.chunkChipText === expected.chunkId, `证据原文 chunkId 与真实数据不符：${evidenceFacts.chunkChipText}`)
  check(evidenceFacts.highlightTexts.length > 0, '证据正文没有高亮任何确定性字段')
  check(
    evidenceFacts.highlightBackground === 'rgba(255, 214, 102, 0.45)',
    `证据正文高亮底色与基准 .qbox mark 不符：${evidenceFacts.highlightBackground}`,
  )
  check(
    evidenceFacts.locateBackground === 'rgba(23, 107, 117, 0.12)',
    `证据定位高亮底色与基准 .hl 不符：${evidenceFacts.locateBackground}`,
  )
  check(
    evidenceFacts.locateMarks.includes(expected.documentId) && evidenceFacts.locateMarks.includes(expected.revisionId),
    `证据定位区未高亮 document / revision：${JSON.stringify(evidenceFacts.locateMarks)}`,
  )
  check(
    !evidenceFacts.locateMarks.includes('—'),
    `证据定位区把缺失字段「—」也高亮了：${JSON.stringify(evidenceFacts.locateMarks)}`,
  )
  check(
    openFacts.landed === true || openFacts.honestNotice !== undefined,
    `「在文档中打开」既未落到真实分块，也没有诚实提示：${JSON.stringify(openFacts).slice(0, 300)}`,
  )
  check(
    expected.normalizedText !== '' && evidenceFacts.sheetText.includes(expected.normalizedText),
    '证据原文正文与真实命中片段不一致',
  )
  check(
    !evidenceFacts.sheetText.includes('文档正文由知识库模块提供'),
    '证据原文仍渲染无意义说明小字',
  )
  check(evidenceFacts.hasCopy === true && evidenceFacts.copyEnabled === true, '复制片段按钮缺失或被禁用')
  check(
    evidenceFacts.copiedText === expected.text && evidenceFacts.copyToast === true,
    '复制片段写入的正文与当前证据不一致，或缺少提示',
  )
  check(evidenceFacts.hasOpen === true && evidenceFacts.hasOpenData === true, '「在文档中打开」缺少 trace 集成标记')
  check(evidenceFacts.openDisabled === false, '集成层已接入，文档入口仍被禁用')
  check(evidenceFacts.openTitle.includes('定位'), `文档入口提示未说明定位行为：${evidenceFacts.openTitle}`)
  check(tipFacts !== null && tipFacts.visible === '1', 'span 浮层未显示')
  check(keyboardFacts.afterDown !== null && keyboardFacts.afterDown !== keyboardFacts.afterSecondDown, '时间线键盘导航未移动')
  check(keyboardFacts.focusedRun !== null, '列表键盘导航未聚焦到 run')
  check(rerunFacts.after !== '' && rerunFacts.after !== rerunFacts.before, '重跑未产生新 runId')
  if (evalCtxFacts === null || backFacts === null) {
    record.crossLane = {
      backToSameCase: null,
      note: '评测 Case 详情不可用，未执行来源条与返回落点验证',
    }
  } else {
  check(backToCase === true, '来源条缺少「返回 Case 审查」按钮')
  check(evalCtxFacts.text.includes('来自评测 Case'), `来源条缺少「来自评测 Case」：${evalCtxFacts.text}`)
  check(evalCtxFacts.buttonLabel === '返回 Case 审查', `来源条返回按钮文案不符：${evalCtxFacts.buttonLabel}`)
  check(evalCtxFacts.hasChartIcon === true, '来源条缺少基准的图标')
  // 基准最终 computed style：padding 9px 24px、字号 12px、按钮 26px 高 / 999px 圆角 / 左自动外边距。
  check(evalCtxFacts.padding === '9px 24px', `来源条内边距与基准不符：${evalCtxFacts.padding}`)
  check(evalCtxFacts.fontSize === '12px', `来源条字号与基准不符：${evalCtxFacts.fontSize}`)
  check(evalCtxFacts.buttonHeight === '26px', `返回按钮高度与基准不符：${evalCtxFacts.buttonHeight}`)
  check(evalCtxFacts.buttonRadius === '999px', `返回按钮圆角与基准不符：${evalCtxFacts.buttonRadius}`)
  check(evalCtxFacts.rightGap !== null && Math.abs(evalCtxFacts.rightGap) <= 1, `返回按钮未右对齐：右侧余量 ${evalCtxFacts.rightGap}`)
  check(
    caseQuestion !== null && evalCtxFacts.text.includes(caseQuestion),
    `来源条未展示真实 Case 问题：${caseQuestion}`,
  )
  // 有同问 run 必须定位到它；没有同问 run 必须给出诚实空态，不能拿别的 run 冒充。
  check(
    caseQuestion !== null &&
      (evalCtxFacts.detailQuestion === caseQuestion ||
        evalCtxFacts.missingHint.includes('没有找到该评测 Case 对应的运行')),
    `既未定位到该 Case 的 run，也没有诚实提示：详情问题 ${evalCtxFacts.detailQuestion} / ${evalCtxFacts.missingHint}`,
  )
  // 提示存在时列表必须仍可用，不能被空态锁死。
  check(
    !evalCtxFacts.missingHint.includes('没有找到该评测 Case 对应的运行') || evalCtxFacts.runRowsClickable > 0,
    '评测 Case 无同问 run 时列表被锁死，无法查看其它运行',
  )
  check(backFacts.onCasePage === true, '返回后未落到 Case 审查页')
  // 「返回后是否精确选中原 Case」由 App.vue + EvalConsole.openCase 决定（共享 / 他 lane 文件），
  // trace lane 只负责按钮与事件。未完成时显式列为跨 lane 待办，不能让整轮验收看起来全绿。
  const backToSameCase = caseQuestion !== null && backFacts.heading === caseQuestion
  record.crossLane = {
    backToSameCase,
    note: backToSameCase
      ? ''
      : '返回 Case 审查后未精确选中原 Case：需 App.vue / EvalConsole.openCase 在 case 分支挂载后再 select',
  }
  }
  check(record.consoleErrors.length === 0, `页面存在 ${record.consoleErrors.length} 条 console error`)
  // 失败定位依赖真实失败 run；没有数据时不能伪装成通过，必须显式标记未覆盖并让验收不通过。
  if (failureFacts.pillCount === 0) {
    record.failureProbe = 'skipped-no-failed-run'
    check(failureFacts.available === false, '失败计数为 0 却筛选出了 run')
    check(failureFacts.emptyHint.includes('没有匹配'), `失败筛选空态文案异常：${failureFacts.emptyHint}`)
    check(
      process.env.ALLOW_NO_FAILED_RUN === '1',
      '库内无失败 run，失败定位与错误条断言未执行；需准备失败数据或显式设置 ALLOW_NO_FAILED_RUN=1',
    )
  } else {
    record.failureProbe = 'executed'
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
