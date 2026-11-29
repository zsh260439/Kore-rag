/* 把参考 Demo（koreai-app.html）的评测台 13 页渲染成截图，作为 1:1 比对基准。
 * 用法：node scripts/demo-eval-shots.mjs；输出 docs/evidence/ui/demo-eval-*.png */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const evidenceDir = join(root, 'docs', 'evidence', 'ui')
const DEMO = 'file:///C:/Users/123/WorkBuddy/2026-11-13-00-32-07/koreai-app.html'
const CDP_PORT = Number(process.env.DEMO_CDP_PORT ?? 9333)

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

async function main() {
  mkdirSync(evidenceDir, { recursive: true })
  if (!(await cdpOnline())) {
    const exe = EDGE_CANDIDATES.find((candidate) => existsSync(candidate))
    if (!exe) throw new Error('未找到 Edge')
    spawn(
      exe,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        '--no-first-run',
        '--disable-gpu',
        '--window-size=1440,900',
        '--allow-file-access-from-files',
        'about:blank',
      ],
      { detached: true, stdio: 'ignore' },
    )
    for (let i = 0; i < 40 && !(await cdpOnline()); i += 1) await sleep(300)
  }

  const target = await fetch(
    `http://127.0.0.1:${CDP_PORT}/json/new?${encodeURIComponent(DEMO)}`,
    { method: 'PUT' },
  ).then((response) => response.json())

  const ws = new WebSocket(target.webSocketDebuggerUrl)
  let id = 0
  const pending = new Map()
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (typeof message.id === 'number' && pending.has(message.id)) {
      pending.get(message.id)(message)
      pending.delete(message.id)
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
    if (result.result?.exceptionDetails) throw new Error(result.result.exceptionDetails.text)
    return result.result?.result?.value
  }
  await new Promise((resolve) => (ws.onopen = resolve))
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await sleep(1500)

  const opened = await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('button, a')]
    const target = buttons.find((el) => /评测/.test(el.textContent))
    if (!target) return buttons.slice(0, 20).map((el) => el.textContent.trim()).filter(Boolean)
    target.click()
    return 'clicked:' + target.textContent.trim()
  })()`)
  console.log('入口：', opened)
  await sleep(1200)

  const pages = [
    ['dash', '总览', 'dash', '概览'],
    ['activity', '总览', 'activity', '活动'],
    ['todo', '总览', 'todo', '待办'],
    ['tasks', '评测', 'tasks', '任务队列'],
    ['report', '评测', 'report', '报告'],
    ['case', '评测', 'case', 'Case 审查'],
    ['config', '配置', 'config', '配置版本'],
    ['index', '配置', 'index', '索引版本'],
    ['prompt', '配置', 'prompt', 'Prompt 管理'],
    ['dataset', '数据集', 'dataset', '数据集'],
    ['docs', '数据集', 'docs', '文档库'],
    ['cost', '成本', 'cost', '用量与账单'],
    ['price', '成本', 'price', '单价表'],
  ]

  const shots = []
  for (const [slug, , page, label] of pages) {
    const ok = await evaluate(`(() => {
      KoreConsole.go(${JSON.stringify(page)})
      return document.querySelector('#content h1')?.textContent.trim() ?? null
    })()`)
    await sleep(500)
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
    writeFileSync(join(evidenceDir, `demo-eval-${slug}.png`), Buffer.from(shot.result.data, 'base64'))
    shots.push(`${slug}:${ok}`)
    console.log(label, '→', ok)
  }
  console.log('截图：', shots.join(', '))
  ws.close()
  process.exit(0)
}

main().catch((error) => {
  console.error('Demo 截图失败：', error)
  process.exit(1)
})
