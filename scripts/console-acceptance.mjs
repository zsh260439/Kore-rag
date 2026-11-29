/* 四模块 Console 样式返工后的集成 CDP 验收（知识库 / 链路追踪 / 评测台 / 设置）。
 *
 * 不装新依赖：Node 内置 WebSocket + fetch 驱动 CDP，无头 Edge 承载 1440x900 页面。
 * 验收事实：四模块可达、列表钻取与返回、状态页签切换、评测四子页与返回对话、设置作用域联动、
 * 全程无 Runtime.exceptionThrown；集成截图落 docs/evidence/ui/console-accept-*.png，
 * 结构化结论覆盖写入同目录 browser-acceptance.json。
 * 选择器以模块返工后的 aria-label / 基准语义类名为钩子（见各模块 anchors.md）。
 *
 * 环境变量：FRONTEND_URL（默认 http://localhost:5173）、CDP_PORT（默认 9222）。
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const evidenceDir = join(root, 'docs', 'evidence', 'ui')
const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:5173'
const CDP_PORT = Number(process.env.CDP_PORT ?? 9222)

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function cdpOnline() {
  try {
    const response = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)
    return response.ok
  } catch {
    return false
  }
}

function launchEdge() {
  const exe = EDGE_CANDIDATES.find((candidate) => existsSync(candidate))
  if (!exe) throw new Error('未找到 Edge 可执行文件（headless CDP 验收需要 Edge/Chromium）')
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
      consoleLogs.push({
        type: message.params.type,
        args: message.params.args.map((arg) => arg.value ?? arg.description),
      })
    }
  }

  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const mid = ++id
      pending.set(mid, resolve)
      ws.send(JSON.stringify({ id: mid, method, params }))
    })

  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (result.result?.exceptionDetails) {
      const d = result.result.exceptionDetails
      throw new Error(d.exception?.description ?? d.text)
    }
    return result.result?.result?.value
  }

  const screenshot = async (name) => {
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
    writeFileSync(join(evidenceDir, name), Buffer.from(shot.result.data, 'base64'))
  }

  return { ws, send, evaluate, screenshot, exceptions, consoleLogs, close: () => ws.close() }
}

/** 页面内：按可见按钮文本（精确或包含）点击，可限定容器选择器。 */
function clickButton(text, { exact = false, scope = 'document' } = {}) {
  return `(() => {
    const root = ${scope === 'document' ? 'document' : `document.querySelector(${JSON.stringify(scope)})`};
    if (!root) return false
    const buttons = [...root.querySelectorAll('button')].filter((el) => el.offsetParent !== null)
    const match = buttons.find((el) => {
      const content = el.textContent.trim()
      return ${exact ? `content === ${JSON.stringify(text)}` : `content.includes(${JSON.stringify(text)})`}
    })
    if (!match) return false
    match.click()
    return true
  })()`
}

/** 页面内：按文本点击评测台导航按钮。 */
function clickEvalTab(text) {
  return `(() => {
    const tab = [...document.querySelectorAll('[role="tab"]')]
      .find((el) => {
        const label = [...el.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent)
          .join('')
          .trim()
        return label === ${JSON.stringify(text)}
      })
    if (!tab) return false
    tab.click()
    return true
  })()`
}

/** 页面内：激活 reka-ui TabsTrigger（mousedown.left，合成 click 不触发）。 */
function clickTabTrigger(text) {
  return `(() => {
    const trigger = [...document.querySelectorAll('[data-slot=tabs-trigger]')]
      .find((el) => el.textContent.trim() === ${JSON.stringify(text)})
    if (!trigger) return false
    trigger.dispatchEvent(new MouseEvent('mousedown', {
      bubbles: true, cancelable: true, button: 0, view: window,
    }))
    return true
  })()`
}

async function waitFor(condition, timeoutMs = 10000, intervalMs = 300) {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    last = await condition()
    if (last) return last
    await sleep(intervalMs)
  }
  throw new Error('等待条件超时，最后探针事实：' + JSON.stringify(last))
}

async function main() {
  mkdirSync(evidenceDir, { recursive: true })

  if (!(await cdpOnline())) {
    launchEdge()
    await waitFor(cdpOnline, 8000)
  }

  const wsUrl = await openPageTarget()
  const client = connect(wsUrl)
  await new Promise((resolve) => (client.ws.onopen = resolve))
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  // window-size 只是外框；用设备指标覆盖固定内容视口为 1440×900。
  await client.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await sleep(1500)

  const viewport = await client.evaluate('({ width: innerWidth, height: innerHeight })')
  if (viewport.width !== 1440 || viewport.height !== 900) {
    throw new Error(`视口不是 1440×900：${JSON.stringify(viewport)}`)
  }

  const screenshots = []
  async function shot(name) {
    await client.screenshot(name)
    screenshots.push(name)
  }
  const facts = {}

  // ===== 知识库：列表（funnel 统计 + 卡片）→ 钻取文档 → 状态页签 → 返回 =====
  if (!(await client.evaluate(clickButton('知识库')))) throw new Error('未找到侧栏「知识库」入口')
  const kbList = await waitFor(async () => {
    return client.evaluate(`(() => {
      const list = document.querySelector('section[aria-label="知识库列表"]')
      if (!list) return null
      const cards = list.querySelectorAll('[aria-label^="打开"]')
      const funnel = list.querySelectorAll('.funnel .fn')
      return cards.length > 0 ? { cards: cards.length, funnel: funnel.length } : null
    })()`)
  })
  facts.kbList = kbList
  await shot('console-accept-kb-list.png')

  await client.evaluate(`document.querySelector('section[aria-label="知识库列表"] [aria-label^="打开"]').click()`)
  const kbDocs = await waitFor(async () => {
    return client.evaluate(`(() => {
      const docs = document.querySelector('section[aria-label="知识库文档"]')
      if (!docs) return null
      const rows = docs.querySelectorAll('.doc-row')
      const head = docs.querySelector('.doc-head')
      const scroll = docs.querySelector('.doc-scroll')
      const tabs = [...docs.querySelectorAll('button')].filter((b) => /^(全部|就绪|处理中|失败)/.test(b.textContent.trim()))
      return rows.length > 0 && tabs.length >= 4 && head && scroll
        ? { rows: rows.length, tabs: tabs.length, virtual: scroll.clientHeight > 0 }
        : null
    })()`)
  })
  facts.kbDocs = kbDocs
  await shot('console-accept-kb-docs.png')

  if (!(await client.evaluate(clickButton('就绪', { scope: 'section[aria-label="知识库文档"]' })))) {
    throw new Error('知识库文档页「就绪」页签点击失败')
  }
  const kbTabSelected = await waitFor(async () => {
    return client.evaluate(`(() => {
      const active = document.querySelector('section[aria-label="知识库文档"] .tab.on')
      return active?.textContent.includes('就绪') ? true : null
    })()`)
  })
  facts.kbTabSelected = kbTabSelected
  if (!(await client.evaluate(`(() => {
    const back = document.querySelector('button[aria-label="返回知识库列表"]')
    if (!back) return false
    back.click()
    return true
  })()`))) throw new Error('未找到知识库返回按钮')
  await waitFor(async () => client.evaluate(`Boolean(document.querySelector('section[aria-label="知识库列表"]'))`))

  // ===== 链路追踪：真实 run 列表 → 详情 + 检查器 =====
  if (!(await client.evaluate(clickButton('链路追踪')))) throw new Error('未找到「链路追踪」入口')
  const traceList = await waitFor(async () => {
    return client.evaluate(`(() => {
      const runs = document.querySelector('aside[aria-label="运行列表"]')
      if (!runs) return null
      const rows = runs.querySelectorAll('.runlist button')
      return rows.length > 0 ? { rows: rows.length } : null
    })()`)
  })
  facts.traceList = traceList
  await shot('console-accept-trace-list.png')

  await client.evaluate(`document.querySelector('aside[aria-label="运行列表"] .runlist button').click()`)
  const traceDetail = await waitFor(async () => {
    return client.evaluate(`(() => {
      const main = document.querySelector('.rd-main')
      const insp = document.querySelector('.insp')
      const pre = document.querySelector('.insp pre')
      return main && insp ? { hasInsp: true, preLength: pre?.textContent.length ?? 0 } : null
    })()`)
  })
  facts.traceDetail = traceDetail
  await shot('console-accept-trace-detail.png')

  // ===== 评测台：全屏独立壳，5 组一级导航 × 组内页签（13 页）+ 返回对话 =====
  if (!(await client.evaluate(clickButton('评测台')))) throw new Error('未找到「评测台」入口')
  await waitFor(async () => client.evaluate(`Boolean(document.querySelector('aside[aria-label="评测台侧栏"]'))`))
  const evalGroups = [
    ['总览', [
      ['概览', 'dash', 'console-accept-eval-dash.png'],
      ['活动', 'activity', 'console-accept-eval-activity.png'],
      ['待办', 'todo', 'console-accept-eval-todo.png'],
    ]],
    ['评测', [
      ['任务队列', 'tasks', 'console-accept-eval-tasks.png'],
      ['报告', 'report', 'console-accept-eval-report.png'],
      ['Case 审查', 'case', 'console-accept-eval-case.png'],
    ]],
    ['配置', [
      ['配置版本', 'config', 'console-accept-eval-config.png'],
      ['索引版本', 'index', 'console-accept-eval-index.png'],
      ['Prompt 管理', 'prompt', 'console-accept-eval-prompt.png'],
    ]],
    ['数据集', [
      ['数据集', 'dataset', 'console-accept-eval-dataset.png'],
      ['文档库', 'docs', 'console-accept-eval-docs.png'],
    ]],
    ['成本', [
      ['用量与账单', 'cost', 'console-accept-eval-cost.png'],
      ['单价表', 'price', 'console-accept-eval-price.png'],
    ]],
  ]
  const evalPages = []
  const evalLayout = []
  for (const [group, pages] of evalGroups) {
    if (!(await client.evaluate(clickButton(group, { exact: true, scope: 'nav[aria-label="评测台导航"]' })))) {
      throw new Error(`评测台一级导航「${group}」点击失败`)
    }
    for (const [label, id, png] of pages) {
      if (!(await client.evaluate(clickEvalTab(label)))) {
        throw new Error(`评测台子页「${label}」点击失败`)
      }
      const page = await waitFor(async () => {
        return client.evaluate(`(() => {
          const wrap = document.querySelector('[data-eval-page="${id}"]')
          if (!wrap) return null
          const h1 = wrap.querySelector('h1')
          if (!h1) return null
          const active = [...document.querySelectorAll('[role=tab]')]
            .find((el) => el.getAttribute('aria-selected') === 'true')
          const activeLabel = active === undefined ? null : [...active.childNodes]
            .filter((node) => node.nodeType === Node.TEXT_NODE)
            .map((node) => node.textContent)
            .join('')
            .trim()
          const wrapRect = wrap.getBoundingClientRect()
          const h1Style = getComputedStyle(h1)
          return {
            h1: h1.textContent.trim(),
            tab: activeLabel,
            wrapWidth: Math.round(wrapRect.width),
            h1Font: h1Style.fontSize + '/' + h1Style.lineHeight + '/' + h1Style.fontWeight,
            sidebar: Math.round(document.querySelector('aside[aria-label="评测台侧栏"]').getBoundingClientRect().width),
            bg: getComputedStyle(document.querySelector('main.eval-shell')).backgroundColor,
            buttons: [...wrap.querySelectorAll('header button')].map((el) => el.textContent.trim()),
            empty: wrap.querySelector('[data-eval-empty]') !== null,
          }
        })()`)
      })
      if (page.h1 !== label) throw new Error(`评测台「${label}」页 h1 不一致：${page.h1}`)
      if (page.tab !== label) throw new Error(`评测台「${label}」激活页签不一致：${page.tab}`)
      if (page.wrapWidth !== 1080) throw new Error(`评测台「${label}」版心宽度不是 1080：${page.wrapWidth}`)
      if (page.h1Font !== '24px/30px/650') throw new Error(`评测台「${label}」标题排版不符：${page.h1Font}`)
      if (page.sidebar !== 226) throw new Error(`评测台「${label}」侧栏宽度不是 226：${page.sidebar}`)
      if (page.bg !== 'rgb(250, 249, 246)') throw new Error(`评测台「${label}」底色不符：${page.bg}`)
      evalLayout.push({ page: `${group}/${label}`, ...page })
      await shot(png)
      evalPages.push(`${group}/${label}`)
    }
  }
  facts.evalPages = evalPages
  facts.evalLayout = evalLayout
  if (!(await client.evaluate(`(() => {
    const back = document.querySelector('button[aria-label="返回对话"]')
    if (!back) return false
    back.click()
    return true
  })()`))) throw new Error('未找到「返回对话」按钮')
  await waitFor(async () => client.evaluate(`!document.querySelector('aside[aria-label="评测台侧栏"]')`))

  // ===== 设置：页头 + 作用域联动（reka Tabs，mousedown） =====
  if (!(await client.evaluate(clickButton('设置')))) throw new Error('未找到「设置」入口')
  await waitFor(async () => client.evaluate(`Boolean(document.querySelector('[aria-label="参数联动预览"]'))`))
  await shot('console-accept-set.png')
  if (!(await client.evaluate(clickTabTrigger('单库覆盖')))) throw new Error('设置「单库覆盖」触发器未找到')
  const scopeSwitched = await waitFor(async () => {
    return client.evaluate(`(() => {
      const trigger = [...document.querySelectorAll('[data-slot=tabs-trigger]')]
        .find((el) => el.textContent.trim() === '单库覆盖')
      return trigger?.getAttribute('data-state') === 'active' ? true : null
    })()`)
  })
  facts.settingsScopeSwitched = scopeSwitched
  await client.evaluate(clickTabTrigger('全局默认'))
  await sleep(300)

  // ===== 异常断言与验收记录 =====
  if (client.exceptions.length > 0) {
    throw new Error('页面捕获到 Runtime.exceptionThrown：\n' + client.exceptions.join('\n---\n'))
  }

  const record = {
    capturedAt: new Date().toISOString(),
    frontendUrl: FRONTEND_URL,
    backendUrl: process.env.BACKEND_URL ?? 'http://localhost:3101',
    viewport,
    scope: '知识库 / 链路追踪 / 评测台 / 设置 四模块样式返工集成验收（基准 koreai-app.html）',
    result: 'pass',
    runtimeExceptions: client.exceptions,
    consoleErrors: client.consoleLogs.filter((log) => log.type === 'error'),
    facts,
    screenshots,
  }
  if (record.consoleErrors.length > 0) {
    record.result = 'fail'
    throw new Error('页面控制台存在 error 级日志：\n' + JSON.stringify(record.consoleErrors, null, 2))
  }
  writeFileSync(join(evidenceDir, 'browser-acceptance.json'), JSON.stringify(record, null, 2))

  client.close()
  console.log('Console 集成验收通过：四模块可达、钻取/页签/子页/返回正常、无 Runtime 异常。')
  console.log('事实：' + JSON.stringify(facts))
  console.log('截图：' + screenshots.join(', '))
  process.exit(0)
}

main().catch((error) => {
  console.error('Console 验收失败：', error)
  process.exit(1)
})
