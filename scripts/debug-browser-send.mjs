/* CDP 无头 Edge 实测驱动（D 分区验收，独立 3102 后端 + 5174 前端）。
 *
 * 流程：打开前端实例 → 输入主问题并回车 → 轮询观测逐 delta 正文与过程步骤逐步出现
 * → 终态截流式终态图 → 展开首个步骤截展开图 → 点开引用锚点弹窗截 340px 弹窗图
 * → 切到知识库页读取真实统计卡片截图。观测与截图落 docs/evidence/ui/。
 *
 * 不装新依赖：Node 22 内置 WebSocket + fetch 驱动 CDP；复用 /json/new 页面会话方法。
 * 环境变量：
 *   FRONTEND_URL  前端实例地址（默认 http://localhost:5174）
 *   CDP_PORT      无头 Edge 调试端口（默认 9222）
 *   QUESTION      提问文本（默认「接口版本与兼容规则」，真实语料支撑用例）
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const evidenceDir = join(root, 'docs', 'evidence', 'ui')
const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:5174'
const CDP_PORT = Number(process.env.CDP_PORT ?? 9222)
const QUESTION = process.env.QUESTION ?? '接口版本与兼容规则'

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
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
  if (!exe) throw new Error('未找到 Edge 可执行文件（headless 实测需要 Edge/Chromium）')
  return spawn(
    exe,
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--window-size=1440,900',
      'about:blank'
    ],
    { detached: true, stdio: 'ignore' }
  )
}

async function openPageTarget() {
  const created = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?${encodeURIComponent(FRONTEND_URL)}`, {
    method: 'PUT'
  }).then((response) => response.json())
  if (!created.webSocketDebuggerUrl) throw new Error('CDP 未返回页面 WebSocket 地址')
  return created.webSocketDebuggerUrl
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let id = 0
  const pending = new Map()
  const network = []
  const consoleLogs = []
  let streamRequestId = null

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (typeof message.id === 'number' && pending.has(message.id)) {
      pending.get(message.id)(message)
      pending.delete(message.id)
    }
    if (message.method === 'Network.requestWillBeSent') {
      network.push({
        phase: 'request',
        url: message.params.request.url,
        method: message.params.request.method,
        postData: message.params.request.postData
      })
    }
    if (message.method === 'Network.responseReceived') {
      network.push({ phase: 'response', url: message.params.response.url, status: message.params.response.status })
      if (message.params.response.url.includes('/api/chat/stream')) streamRequestId = message.params.requestId
    }
    if (message.method === 'Runtime.consoleAPICalled') {
      consoleLogs.push({
        type: message.params.type,
        args: message.params.args.map((arg) => arg.value ?? arg.description)
      })
    }
    if (message.method === 'Runtime.exceptionThrown') {
      consoleLogs.push({
        exception: message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text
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
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    return result.result?.result?.value
  }

  const screenshot = async (name) => {
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
    const data = shot.result.data
    writeFileSync(join(evidenceDir, name), Buffer.from(data, 'base64'))
  }

  const getStreamBody = async () => {
    if (!streamRequestId) return { requestId: null, lineCount: 0, head: '', tail: '' }
    const body = await send('Network.getResponseBody', { requestId: streamRequestId })
    const text = body.result?.body ?? ''
    const lines = text.split('\n').filter((line) => line.trim().length > 0)
    return { requestId: streamRequestId, lineCount: lines.length, head: text.slice(0, 300), tail: text.slice(-600) }
  }

  return { ws, send, evaluate, screenshot, getStreamBody, network, consoleLogs, close: () => ws.close() }
}

/** DOM 观测快照：正文、过程步骤标题/状态/时长、摘要行标题、引用标记数。选择器对齐官方 Trace 的 data-slot。 */
const DOM_PROBE = `(() => {
  const main = document.querySelector('main') || document.body
  const text = (el, slot) => el?.querySelector('[data-slot=' + slot + ']')?.textContent?.trim() ?? ''
  const steps = [...main.querySelectorAll('[data-slot=trace-line]')].slice(1).map((el) => ({
    title: text(el, 'trace-title'),
    state: el.getAttribute('data-status') ?? 'done',
    ms: [...el.querySelectorAll('[data-slot=trace-description]')].map((d) => d.textContent?.trim()).find((t) => /(ms|—)$/.test(t ?? '')) ?? '',
    open: el.closest('[data-slot=trace-collapsible-trigger]')?.getAttribute('aria-expanded') === 'true'
  }))
  const summary = main.querySelector('[data-slot=trace-collapsible-trigger] [data-slot=trace-title]')?.textContent?.trim() ?? ''
  const refs = [...main.querySelectorAll('section[aria-label="引用来源"] button')].length
  const answer = [...main.querySelectorAll('p')].map((p) => p.textContent).filter(Boolean).join('\\n')
  return { answer, summary, steps, refs }
})()`

async function waitFor(condition, timeoutMs, intervalMs = 300) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await condition()) return true
    await sleep(intervalMs)
  }
  return false
}

async function main() {
  mkdirSync(evidenceDir, { recursive: true })

  if (!(await cdpOnline())) {
    launchEdge()
    await waitFor(cdpOnline, 5000)
  }

  const wsUrl = await openPageTarget()
  const client = connect(wsUrl)
  await new Promise((resolve) => (client.ws.onopen = resolve))

  await client.send('Page.enable')
  await client.send('Runtime.enable')
  await client.send('Network.enable')

  const ready = await waitFor(async () => Boolean(await client.evaluate(`!!document.querySelector('textarea')`)), 8000)
  if (!ready) throw new Error('前端未在 8s 内挂载 textarea')

  await client.evaluate(`(() => {
    const ta = document.querySelector('textarea')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set
    setter.call(ta, ${JSON.stringify(QUESTION)})
    ta.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await sleep(300)
  await client.evaluate(`(() => {
    const btn = document.querySelector('button[aria-label="发送"]')
    btn?.click()
    return Boolean(btn)
  })()`)

  // 轮询观测：过程步骤首次出现截过程活图；正文稳定后截流式终态图。
  let liveShot = false
  let lastAnswer = ''
  let stableRounds = 0
  const observations = []
  const deadline = Date.now() + 15_000

  while (Date.now() < deadline) {
    await sleep(700)
    const snapshot = await client.evaluate(DOM_PROBE)
    observations.push({ at: Date.now(), snapshot })

    if (!liveShot && Array.isArray(snapshot?.steps) && snapshot.steps.length > 0) {
      await client.screenshot('process-live.png')
      liveShot = true
    }

    const answer = String(snapshot?.answer ?? '')
    if (answer === lastAnswer && answer.length > 0) stableRounds += 1
    else stableRounds = 0
    lastAnswer = answer

    if (stableRounds >= 2) break
  }

  await client.screenshot('stream-live.png')
  const finalSnapshot = await client.evaluate(DOM_PROBE)

  // 终态：先展开摘要行，再展开首个有详情的步骤（检索/生成/思考优先），截过程展开回看图。
  await client.evaluate(`(() => {
    const triggers = [...document.querySelectorAll('[data-slot=trace-collapsible-trigger]')]
    triggers[0]?.click()
    const target = triggers.slice(1).find((t) => /检索|生成|思考|小结/.test(t.textContent ?? '')) ?? triggers[1]
    target?.click()
    return triggers.length
  })()`)
  await sleep(900)
  const expandedSnapshot = await client.evaluate(DOM_PROBE)
  await client.screenshot('process-expanded.png')

  // 引用锚点弹窗：点开「引用来源」卡片首条，截 340px 弹窗。
  const refCount = Number(finalSnapshot?.refs ?? 0)
  let popover = { open: false, text: null }
  if (refCount > 0) {
    await client.evaluate(`document.querySelector('section[aria-label="引用来源"] button')?.click()`)
    await sleep(500)
    popover = await client.evaluate(`(() => {
      const pop = document.querySelector('[role="dialog"][aria-label="引用详情"]')
      return { open: Boolean(pop), text: pop?.textContent?.trim() ?? null }
    })()`)
    await client.screenshot('citation-pop.png')
  }

  // 知识库页：读取 Console 聚合统计卡片。
  await client.evaluate(`(() => {
    const item = [...document.querySelectorAll('button, a')].find((el) => el.textContent?.trim() === '知识库')
    item?.click()
    return Boolean(item)
  })()`)
  await sleep(700)
  const kbSnapshot = await client.evaluate(`(() => {
    const cards = [...document.querySelectorAll('.grid-cols-4 > div')].map((card) => ({
      label: card.querySelector('span')?.textContent?.trim() ?? '',
      value: card.querySelectorAll('span')[1]?.textContent?.trim() ?? ''
    }))
    const statusLine = [...document.querySelectorAll('.mb-8 span')].map((el) => el.textContent?.trim())
    return { cards, statusLine }
  })()`)
  await client.screenshot('kb-stats.png')

  const stream = await client.getStreamBody()

  const evidence = {
    capturedAt: new Date().toISOString(),
    frontendUrl: FRONTEND_URL,
    backendUrl: 'http://localhost:3102',
    question: QUESTION,
    finalSnapshot,
    expandedSnapshot,
    observations,
    popover,
    kbSnapshot,
    stream,
    network: client.network,
    consoleLogs: client.consoleLogs
  }
  writeFileSync(join(evidenceDir, 'browser-acceptance.json'), JSON.stringify(evidence, null, 2))

  console.log('[BROWSER] 观测：', JSON.stringify({ finalSnapshot, expandedSnapshot, popover, kbSnapshot, stream }, null, 2))
  console.log('[BROWSER] 截图：process-live.png / stream-live.png / process-expanded.png / citation-pop.png / kb-stats.png')
  client.close()
}

main().catch((error) => {
  console.error('[BROWSER] 实测失败：', error instanceof Error ? error.message : String(error))
  process.exit(1)
})
