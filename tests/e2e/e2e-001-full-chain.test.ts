/**
 * E2E-001 全链主链：上传附件登记 → 发送消息 → 流回放 → 引用 → trace → 历史 / run 列表。
 *
 * 口径：docs/migration/02 §4/§8/§9、docs/evidence/BACKEND-INTEGRATION.md §4/§8。
 * 自包含：进程内装配默认模块（内存 fixture 检索 + fixture 生成器 + 内存 tracker/历史/附件），
 * 不依赖外部常驻服务；链路在单次进程生命周期内走完（BACKEND-INTEGRATION §6 无持久化）。
 *
 * 环节状态（§8）：上传=部分可用（仅内存元数据）；索引=阻塞（本用例不伪造索引成功）；
 * 检索=可用（fixture）；流=可用（一次性回放）；引用=可用；trace=部分可用（内存）；历史=部分可用（内存派生）。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  getJson,
  postJson,
  readStreamEvents,
  startE2eServer,
  waitRunTerminal,
  type E2eServer
} from './helpers/bootstrap.js'

const CONVERSATION_ID = 'e2e-001-conv'
const QUERY = '冷链药品运输温度要求'

describe('E2E-001 全链：上传 → 发送 → 流 → 引用 → trace → 历史', () => {
  let server: E2eServer
  let attachment: { id: string; name: string; sizeBytes: number; ext: string | null; storage: string }
  let runId: string
  let events: Array<Record<string, any>>

  beforeAll(async () => {
    server = await startE2eServer()
  })

  afterAll(async () => {
    await server.close()
  })

  it('1. 附件登记：201 元数据记录，storage=memory-fixture，不落盘/不解析', async () => {
    const res = await postJson(server.baseUrl, '/api/chat/attachments', {
      name: '冷链补充说明.md',
      sizeBytes: 2048
    })
    expect(res.status).toBe(201)
    expect(res.body.ok).toBe(true)
    attachment = res.body.attachment
    expect(attachment.id).toBeTruthy()
    expect(attachment.name).toBe('冷链补充说明.md')
    expect(attachment.sizeBytes).toBe(2048)
    expect(attachment.ext).toBe('md')
    expect(attachment.storage).toBe('memory-fixture')
  })

  it('2. 发送消息：201 快照携带附件元数据，mode=rag / think=true', async () => {
    const res = await postJson(server.baseUrl, `/api/conversations/${CONVERSATION_ID}/messages`, {
      clientMessageId: 'e2e-001-msg-1',
      query: QUERY,
      mode: 'rag',
      think: true,
      kbIds: ['kb-1'],
      documentIds: [],
      attachments: [{ id: attachment.id, name: attachment.name, sizeBytes: attachment.sizeBytes }],
      clientConfigVersion: 1
    })
    expect(res.status).toBe(201)
    expect(res.body.ok).toBe(true)
    const snapshot = res.body.snapshot
    runId = snapshot.runId
    expect(snapshot.conversationId).toBe(CONVERSATION_ID)
    expect(snapshot.mode).toBe('rag')
    expect(snapshot.think).toBe(true)
    expect(snapshot.attachments).toHaveLength(1)
    expect(snapshot.attachments[0].id).toBe(attachment.id)
    expect(snapshot.narrativeVersion).toBe('narrative-v1')
  })

  it('3. 流回放：NDJSON 首事件 run.accepted，末事件为终态，含 citations.ready', async () => {
    const terminal = await waitRunTerminal(server.baseUrl, runId)
    expect(terminal.status).toBe('ok')

    events = await readStreamEvents(server.baseUrl, runId)
    expect(events.length).toBeGreaterThan(0)
    expect(events[0].type).toBe('run.accepted')
    expect(['run.completed', 'run.failed', 'run.cancelled']).toContain(events.at(-1)?.type)

    const seq = events.map((event) => event.seq)
    expect(seq).toEqual([...seq].sort((a, b) => a - b))

    const citationsReady = events.find((event) => event.type === 'citations.ready')
    expect(citationsReady).toBeDefined()
    expect(Array.isArray(citationsReady.data.citations)).toBe(true)
    expect(Array.isArray(citationsReady.data.citationErrors)).toBe(true)
  })

  it('4. trace 与引用：payload 引用命中同 revision/indexVersion，agentic 恒 null，attempts=1', async () => {
    const res = await getJson(server.baseUrl, `/api/runs/${runId}`)
    expect(res.status).toBe(200)
    const payload = res.body.payload
    expect(payload).not.toBeNull()
    expect(payload.mode).toBe('rag')
    expect(payload.think).toBe(true)
    expect(payload.processKind).toBe('template')
    expect(payload.agentic).toBeNull()

    expect(payload.citations.length).toBeGreaterThan(0)
    expect(payload.hits.length).toBeGreaterThan(0)
    for (const citation of payload.citations) {
      const hit = payload.hits.find((item: any) => item.chunkId === citation.chunkId)
      expect(hit).toBeDefined()
      expect(citation.revisionId).toBe(hit.revisionId)
      expect(citation.indexVersionId).toBe(hit.indexVersionId)
    }

    expect(payload.retrieval.attempts).toHaveLength(1)
    expect(payload.trace.ans).toContain('2-8')
    expect(payload.stages.length).toBeGreaterThan(0)
    expect(payload.generation.model).toBe('fixture-llm')
  })

  it('5. 附件不参与检索：命中只来自 fixture 语料，不含附件 id', async () => {
    const res = await getJson(server.baseUrl, `/api/runs/${runId}`)
    const payload = res.body.payload
    const hitDocIds = new Set(payload.hits.map((hit: any) => hit.documentId))
    expect(hitDocIds.has(attachment.id)).toBe(false)
    expect(payload.query.scope.documentIds).toEqual([])
  })

  it('6. 历史：会话列表倒序含本会话；消息配对 user→assistant；run 列表索引可读回', async () => {
    const conversations = await getJson(server.baseUrl, '/api/conversations')
    expect(conversations.status).toBe(200)
    const summary = conversations.body.conversations.find(
      (item: any) => item.conversationId === CONVERSATION_ID
    )
    expect(summary).toBeDefined()
    expect(summary.runCount).toBe(1)
    expect(summary.messageCount).toBe(2)
    expect(summary.processKind).toBe('template')
    expect(summary.lastStatus).toBe('ok')
    expect(summary.updatedAt).not.toBeNull()

    const messages = await getJson(server.baseUrl, `/api/conversations/${CONVERSATION_ID}/messages`)
    expect(messages.status).toBe(200)
    expect(messages.body.messages).toHaveLength(2)
    expect(messages.body.messages[0].role).toBe('user')
    expect(messages.body.messages[0].text).toBe(QUERY)
    expect(messages.body.messages[0].runId).toBe(runId)
    expect(messages.body.messages[1].role).toBe('assistant')
    expect(messages.body.messages[1].text).toContain('2-8')
    expect(messages.body.messages[1].runId).toBe(runId)

    const runs = await getJson(server.baseUrl, '/api/runs')
    expect(runs.status).toBe(200)
    const runSummary = runs.body.runs.find((item: any) => item.runId === runId)
    expect(runSummary).toBeDefined()
    expect(runSummary.conversationId).toBe(CONVERSATION_ID)
    expect(runSummary.model).toBe('fixture-llm')
  })
})
