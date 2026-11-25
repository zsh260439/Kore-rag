/* 端到端耗时拆解：受理→各 stage→首字→终态，全部取真实事件时间戳 */
const BASE = process.env.KORE_BASE_URL ?? 'http://localhost:3101'
const query = process.argv[2] ?? '接口版本与兼容规则'
const t0 = Date.now()
const acc = await fetch(`${BASE}/api/conversations/c-latency/messages`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ clientMessageId: `lat-${t0}`, query, mode: 'rag', think: true, web: false, rewrite: false, kbIds: [], documentIds: [], attachments: [], clientConfigVersion: 0 })
}).then((r) => r.json())
const runId = acc.snapshot?.runId ?? acc.runId
const tAccept = Date.now() - t0
const res = await fetch(`${BASE}/api/chat/stream`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ runId }) })
const reader = res.body.getReader()
const decoder = new TextDecoder()
let buf = ''
let firstDelta = null
let completed = null
const stages = []
const marks = []
for (;;) {
  const { done, value } = await reader.read()
  if (done) break
  buf += decoder.decode(value, { stream: true })
  const lines = buf.split('\n')
  buf = lines.pop() ?? ''
  for (const line of lines) {
    if (!line.trim()) continue
    const e = JSON.parse(line)
    const at = Date.now() - t0
    if (e.type === 'answer.delta' && firstDelta === null) firstDelta = at
    if (e.type === 'stage.completed') stages.push({ name: e.data.name, ms: e.data.ms, at })
    if (e.type === 'stream.metrics') marks.push({ type: e.type, at, data: e.data })
    if (e.type === 'run.completed' || e.type === 'run.failed') completed = { at, type: e.type, metrics: e.data.metrics }
  }
}
console.log(JSON.stringify({ query, runId, acceptMs: tAccept, firstAnswerDeltaMs: firstDelta, totalMs: completed?.at ?? Date.now() - t0, terminal: completed?.type, stages, streamMetrics: marks }, null, 2))