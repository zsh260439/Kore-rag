/* 评测 Case → 链路追踪的真实跳转检查（CDP，1440x900）。
 * 断言：Case 页存在「在链路追踪中查看」；点击后进入链路追踪并显示评测来源条；
 * 「返回 Case 审查」回到原 case。任一失败即非 0 退出。
 */
import { existsSync, mkdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:5173'
const CDP_PORT = Number(process.env.CDP_PORT ?? 9222)
const EDGE = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].find((candidate) => existsSync(candidate))

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function ensureBrowser() {
  try {
    if ((await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).ok) return
  } catch {
    // 未启动则拉起
  }
  spawn(EDGE, [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--window-size=1440,900',
    'about:blank'
  ], { detached: true, stdio: 'ignore' })
  for (let i = 0; i < 40; i += 1) {
    await sleep(250)
    try {
      if ((await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).ok) return
    } catch {
      // 继续等
    }
  }
  throw new Error('CDP 未就绪')
}

class Client {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    this.exceptions = []
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.id !== undefined) {
        const entry = this.pending.get(message.id)
        this.pending.delete(message.id)
        if (message.error) entry?.reject(new Error(message.error.message))
        else entry?.resolve(message.result)
        return
      }
      if (message.method === 'Runtime.exceptionThrown') {
        this.exceptions.push(message.params.exceptionDetails?.text ?? 'unknown')
      }
    })
  }

  send(method, params = {}) {
    const id = (this.id += 1)
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
    return result.result.value
  }
}

async function waitFor(fn, timeout = 8000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const value = await fn()
    if (value) return value
    await sleep(120)
  }
  throw new Error('等待超时')
}

await ensureBrowser()
const target = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?${encodeURIComponent(FRONTEND_URL)}`, {
  method: 'PUT'
}).then((response) => response.json())
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true })
  ws.addEventListener('error', reject, { once: true })
})
const client = new Client(ws)
await client.send('Runtime.enable')
await client.send('Page.enable')
await client.send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false
})

const clickText = (text, scope = 'body') => `(() => {
  const root = document.querySelector(${JSON.stringify(scope)}) ?? document.body
  const el = [...root.querySelectorAll('button')].find((node) => {
    const label = [...node.childNodes]
      .filter((child) => child.nodeType === Node.TEXT_NODE)
      .map((child) => child.textContent)
      .join('')
      .trim()
    return label === ${JSON.stringify(text)}
  })
  if (!el) return false
  el.click()
  return true
})()`

await waitFor(() => client.evaluate(`Boolean(document.querySelector('nav[aria-label="工作台"]'))`))
if (!(await client.evaluate(`(() => {
  const item = [...document.querySelectorAll('nav[aria-label="工作台"] button')]
    .find((node) => node.getAttribute('aria-label') === '评测台' || node.textContent.includes('评测台'))
  if (!item) return false
  item.click()
  return true
})()`))) throw new Error('未找到「评测台」入口')
await waitFor(() => client.evaluate(`Boolean(document.querySelector('[data-eval-page]'))`))
await sleep(400)
if (!(await client.evaluate(`(() => {
  const group = [...document.querySelectorAll('nav[aria-label="评测台导航"] button')]
    .find((node) => node.textContent.trim() === '评测')
  if (!group) return false
  group.click()
  return true
})()`))) throw new Error('未找到「评测」一级导航')
await sleep(400)
if (!(await client.evaluate(`(() => {
  const tab = [...document.querySelectorAll('[role=tab]')].find((node) => {
    const label = [...node.childNodes]
      .filter((child) => child.nodeType === Node.TEXT_NODE)
      .map((child) => child.textContent)
      .join('')
      .trim()
    return label === 'Case 审查'
  })
  if (!tab) return false
  tab.click()
  return true
})()`))) throw new Error('未找到 Case 页签')
await waitFor(() => client.evaluate(`Boolean(document.querySelector('[data-eval-page=case]'))`))

const hasButton = await waitFor(() =>
  client.evaluate(`[...document.querySelectorAll('button')].some((el) => el.textContent.trim() === '在链路追踪中查看')`)
)
if (!hasButton) throw new Error('Case 页缺少「在链路追踪中查看」')
if (!(await client.evaluate(clickText('在链路追踪中查看')))) throw new Error('点击失败')

await waitFor(() => client.evaluate(`Boolean(document.querySelector('[data-trace-eval-context]'))`))
const context = await client.evaluate(
  `document.querySelector('[data-trace-eval-context]').textContent.replace(/\\s+/g, ' ').trim()`
)
if (!context.includes('来自评测 Case')) throw new Error(`来源条文案不符：${context}`)
if (!(await client.evaluate(clickText('返回 Case 审查')))) throw new Error('返回按钮缺失')
await waitFor(() => client.evaluate(`Boolean(document.querySelector('[data-eval-page=case]'))`))

if (client.exceptions.length > 0) throw new Error(`Runtime 异常：${client.exceptions.join(' | ')}`)
console.log(`Case → 链路追踪跳转通过：${context}`)
ws.close()
