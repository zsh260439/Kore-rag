/* 布局回归探针：连发多轮后测量输入框是否被挤出视口（CDP，无新依赖） */
import { writeFileSync } from 'node:fs'

const CDP = 'http://127.0.0.1:9222'
const URL = process.env.FRONTEND_URL ?? 'http://localhost:5173'
const ROUNDS = Number(process.env.ROUNDS ?? 3)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const page = await fetch(`${CDP}/json/new?${URL}`, { method: 'PUT' }).then((r) => r.json())
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
}
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value

await send('Page.enable')
await send('Runtime.enable')
await sleep(3000)

for (let i = 0; i < ROUNDS; i++) {
  await evaluate(`(() => { const ta = document.querySelector('textarea'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set; set.call(ta, '接口版本与兼容规则'); ta.dispatchEvent(new Event('input',{bubbles:true})); return 1 })()`)
  await sleep(400)
  await evaluate(`(() => { document.querySelector('textarea').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})); return 1 })()`)
  await sleep(4000)
}

const metrics = await evaluate(`(() => {
  const composer = document.querySelector('textarea')?.closest('div[class*="rounded-"]')
  const main = document.querySelector('main')
  const scroller = document.querySelector('main [class*="overflow-y-auto"]')
  const r = composer?.getBoundingClientRect()
  return {
    viewport: window.innerHeight,
    composerTop: r ? Math.round(r.top) : null,
    composerBottom: r ? Math.round(r.bottom) : null,
    clipped: r ? r.bottom > window.innerHeight : null,
    mainClient: main?.clientHeight, mainScroll: main?.scrollHeight,
    scrollerClient: scroller?.clientHeight, scrollerScroll: scroller?.scrollHeight
  }
})()`)
console.log(JSON.stringify(metrics, null, 2))
const shot = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync('C:/Users/123/Desktop/kore-rag/docs/evidence/ui/layout-multiturn.png', Buffer.from(shot.result.data, 'base64'))
ws.close()