import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'
import type { RunPayload, RunSnapshot } from '@kore/share-type'
import { DEFAULT_PG_URL, KORE_SCHEMA } from '../src/modules/retrieval/pg/kore-constants.js'
import { PgRuntimeStore } from '../src/modules/chat/persistence/pg-runtime-store.js'
import { RunTracker } from '../src/modules/runs/run-tracker.js'
import { ChatService } from '../src/modules/chat/chat.service.js'
import { ChatController } from '../src/modules/chat/chat.controller.js'
import type { RagRunExecutor } from '../src/modules/runs/rag-run-executor.js'
import type { RunEvent } from '../src/modules/runs/run-event-writer.js'

const CONNECTION_STRING = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
const SEED_RUN = 'rt-run-1'
const SEED_CONV = 'rt-conv-1'
const SEED_ATTACHMENT = 'rt-att-1'

let pool1: Pool
let pool2: Pool
let pool1Ended = false
let dbAvailable = false

function makeSnapshot(): RunSnapshot {
  return {
    runId: SEED_RUN,
    conversationId: SEED_CONV,
    clientMessageId: 'rt-msg-1',
    mode: 'rag',
    think: false,
    web: false,
    rewrite: false,
    kbIds: ['kb-cold-storage'],
    documentIds: [],
    query: '冷链药品运输温度要求',
    attachments: [],
    configVersion: 1,
    indexVersions: ['idx-7'],
    promptVersion: 'prompt-v1',
    narrativeVersion: 'narrative-v1'
  }
}

function okPayload(): RunPayload {
  return {
    mode: 'rag',
    think: false,
    processKind: 'dots',
    narrativeVersion: 'narrative-v1',
    trace: {
      id: SEED_RUN,
      status: 'ok',
      started: new Date().toISOString(),
      user: 'local-user',
      ws: 'Kore-Rag',
      mode: 'rag',
      think: false,
      processKind: 'dots',
      narrativeVersion: 'narrative-v1',
      model: 'fixture-llm',
      q: '冷链药品运输温度要求',
      rewritten: null,
      stopEnum: 'sufficient_evidence',
      ans: '按规范保持 2-8 摄氏度[1]。',
      tin: 0,
      tout: 0,
      ttft: null,
      candidateCount: null,
      recalled: null,
      kept: null,
      cites: 1,
      citedEvidenceCount: 1,
      citedDocumentCount: 1,
      gate: { status: 'pass', coverage: null, scopeCoverage: null, factCoverage: null, matchedRequirementIds: [], missingRequirementIds: [], reasonCodes: ['not_required:knowledge'] },
      drops: null,
      executionMetrics: { retrievalAttempts: 1, agentToolCalls: 0, selfCheckCount: 0, reasoningEventCount: 0, reasoningMs: null }
    },
    query: { raw: '冷链药品运输温度要求', normalized: '冷链药品运输温度要求', rewritten: null, scope: { knowledgeBaseIds: ['kb-cold-storage'], documentIds: [] }, capabilities: { mode: 'rag', think: false, web: false, rewrite: false }, analysis: null },
    retrieval: { attempts: [], stopReason: null, topK: 5, candidateLimit: null, candidateMultiplier: 2, bm25Weight: 0.6, vectorWeight: 0.4, rrfK: 60, candidateCount: null, recalled: null, kept: null, drops: null },
    generation: { model: 'fixture-llm', promptVersionId: 'prompt-v1', temperature: 0, maxTokens: null, ttft: null, genMs: null, usage: { input: 0, output: 0, total: 0, source: 'estimated' }, stream: { chunks: 0, batches: null, chars: 0, ms: null, rate: null, peak: null } },
    stages: [],
    hits: [],
    citations: [],
    citationErrors: [],
    agentic: null,
    error: null
  }
}

function makeEvent(seq: number, type: RunEvent['type']): RunEvent {
  return { v: 1, runId: SEED_RUN, seq, type, occurredAt: new Date().toISOString(), data: {} }
}

async function cleanup(pool: Pool): Promise<void> {
  await pool.query(`DELETE FROM ${KORE_SCHEMA}.run_events WHERE run_id = $1`, [SEED_RUN])
  await pool.query(`DELETE FROM ${KORE_SCHEMA}.runs WHERE run_id = $1`, [SEED_RUN])
  await pool.query(`DELETE FROM ${KORE_SCHEMA}.chat_attachments WHERE id = $1`, [SEED_ATTACHMENT])
}

describe('PG 运行时持久化：重启恢复（kore.runs / run_events / chat_attachments）', () => {
  beforeAll(async () => {
    pool1 = new Pool({ connectionString: CONNECTION_STRING, max: 1 })
    try {
      await pool1.query('SELECT 1')
      dbAvailable = true
    } catch {
      dbAvailable = false
      return
    }
    const schemaSql = readFileSync(
      fileURLToPath(new URL('../src/modules/chat/persistence/runtime-schema.sql', import.meta.url)),
      'utf8'
    )
    await pool1.query(schemaSql)
    await cleanup(pool1)
  })

  afterAll(async () => {
    if (!dbAvailable) return
    const cleanupPool = new Pool({ connectionString: CONNECTION_STRING, max: 1 })
    try {
      await cleanup(cleanupPool)
    } finally {
      await cleanupPool.end()
      if (!pool1Ended) await pool1?.end()
      await pool2?.end()
    }
  })

  it('首轮实例写入 run / 事件 / 附件元数据；关闭连接后新实例从真实存储读回', async () => {
    if (!dbAvailable) return

    // 首轮：实例 1 写入。
    const store1 = new PgRuntimeStore({ pool: pool1, schema: KORE_SCHEMA })
    const tracker1 = new RunTracker(store1)
    await tracker1.register({
      runId: SEED_RUN,
      queueId: 'queue-rt-1',
      conversationId: SEED_CONV,
      source: 'real',
      snapshot: makeSnapshot(),
      controller: new AbortController()
    })
    tracker1.publish(makeEvent(1, 'retrieval.completed'))
    tracker1.publish(makeEvent(2, 'answer.delta'))
    tracker1.complete(SEED_RUN, [makeEvent(3, 'run.completed')], okPayload(), 'ok')

    await store1.saveAttachment({
      id: SEED_ATTACHMENT,
      name: '冷链规范.md',
      sizeBytes: 2048,
      ext: 'md',
      uploadedAt: new Date().toISOString(),
      storage: 'pg-meta-only'
    })

    // 关闭首轮连接池，模拟进程重启。
    await pool1.end()
    pool1Ended = true

    // 新实例：新建连接池与存储，不共享任何内存登记。
    pool2 = new Pool({ connectionString: CONNECTION_STRING, max: 1 })
    const store2 = new PgRuntimeStore({ pool: pool2, schema: KORE_SCHEMA })

    const loadedRun = await store2.loadRun(SEED_RUN)
    expect(loadedRun?.status).toBe('ok')
    expect(loadedRun?.conversationId).toBe(SEED_CONV)
    expect(loadedRun?.payload?.trace.ans).toBe('按规范保持 2-8 摄氏度[1]。')

    const allRuns = await store2.loadAllRuns()
    expect(allRuns.some((run) => run.runId === SEED_RUN)).toBe(true)

    const events = await store2.listEvents(SEED_RUN)
    expect(events.map((event) => event.type)).toEqual(['retrieval.completed', 'answer.delta', 'run.completed'])

    const attachments = await store2.listAttachments()
    const attachment = attachments.find((item) => item.id === SEED_ATTACHMENT)
    expect(attachment).toMatchObject({ name: '冷链规范.md', ext: 'md', storage: 'pg-meta-only' })

    // 控制器历史读模型：新实例内存登记为空，GET 历史 / 会话 / run 全部回读真实存储。
    const chat2 = new ChatService({ now: () => new Date().toISOString(), store: store2 })
    const controller = new ChatController({
      executors: {} as unknown as Record<string, RagRunExecutor>,
      defaultSource: 'real',
      queue: chat2.queue,
      tracker: chat2.tracker,
      attachments: chat2.attachments,
      store: store2,
      now: () => new Date().toISOString(),
      config: { configVersion: 1, indexVersions: ['idx-7'], promptVersion: 'prompt-v1', defaultKbIds: ['kb-cold-storage'] }
    })

    const conversations = await controller.listConversations()
    const convBody = conversations.body as { conversations: Array<{ conversationId: string; runCount: number }> }
    expect(convBody.conversations.some((item) => item.conversationId === SEED_CONV)).toBe(true)

    const messages = await controller.listConversationMessages(SEED_CONV)
    const msgBody = messages.body as { messages: Array<{ role: string; runId: string }> }
    expect(msgBody.messages).toHaveLength(2)
    expect(msgBody.messages[1]).toMatchObject({ role: 'assistant', runId: SEED_RUN })

    const runList = await controller.listRuns()
    const runListBody = runList.body as { runs: Array<{ runId: string }> }
    expect(runListBody.runs.some((item) => item.runId === SEED_RUN)).toBe(true)

    const runDetail = await controller.getRun(SEED_RUN)
    const detailBody = runDetail.body as { status: string; payload: RunPayload }
    expect(detailBody.status).toBe('ok')
    expect(detailBody.payload.trace.ans).toBe('按规范保持 2-8 摄氏度[1]。')
  })
})
