import { describe, expect, it } from 'vitest'
import type { RunPayload, RunSnapshot } from '@kore/share-type'
import { RunTracker } from '../src/modules/runs/run-tracker.js'
import type { RunEvent } from '../src/modules/runs/run-event-writer.js'
import { MemoryRuntimeStore } from '../src/modules/chat/persistence/memory-runtime-store.js'
import type { RuntimeStore } from '../src/modules/chat/persistence/runtime-store.js'
import { AttachmentStore } from '../src/modules/chat/attachment-store.js'

let eventSeq = 0
function makeEvent(runId: string, type: RunEvent['type']): RunEvent {
  return { v: 1, runId, seq: ++eventSeq, type, occurredAt: new Date().toISOString(), data: {} }
}

function makeSnapshot(runId: string, conversationId: string, query: string): RunSnapshot {
  return {
    runId,
    conversationId,
    clientMessageId: 'msg-1',
    mode: 'rag',
    think: false,
    web: false,
    rewrite: false,
    kbIds: ['kb-1'],
    documentIds: [],
    query,
    attachments: [],
    configVersion: 1,
    indexVersions: ['idx-7'],
    promptVersion: 'prompt-v1',
    narrativeVersion: 'narrative-v1'
  }
}

function okPayload(runId: string): RunPayload {
  return {
    mode: 'rag',
    think: false,
    processKind: 'dots',
    narrativeVersion: 'narrative-v1',
    trace: {
      id: runId,
      status: 'ok',
      started: new Date().toISOString(),
      user: 'local-user',
      ws: 'Kore-Rag',
      mode: 'rag',
      think: false,
      processKind: 'dots',
      narrativeVersion: 'narrative-v1',
      model: 'fixture-llm',
      q: '测试问题',
      rewritten: null,
      stopEnum: 'sufficient_evidence',
      ans: '测试回答[1]',
      tin: 0,
      tout: 0,
      ttft: null,
      candidateCount: null,
      recalled: null,
      kept: null,
      cites: 0,
      citedEvidenceCount: 0,
      citedDocumentCount: 0,
      gate: { status: 'pass', coverage: null, scopeCoverage: null, factCoverage: null, matchedRequirementIds: [], missingRequirementIds: [], reasonCodes: ['not_required:knowledge'] },
      drops: null,
      executionMetrics: { retrievalAttempts: 1, agentToolCalls: 0, selfCheckCount: 0, reasoningEventCount: 0, reasoningMs: null }
    },
    query: { raw: '测试问题', normalized: '测试问题', rewritten: null, scope: { knowledgeBaseIds: ['kb-1'], documentIds: [] }, capabilities: { mode: 'rag', think: false, web: false, rewrite: false }, analysis: null },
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

describe('run 登记持久化顺序竞态回归', () => {
  it('register 落库先于首个事件 append：saveRun 完成早于 appendEvent', async () => {
    const calls: Array<{ op: string; runId: string }> = []
    const store: RuntimeStore = {
      storage: 'memory-fixture',
      async saveRun(run) {
        calls.push({ op: 'saveRun', runId: run.runId })
      },
      async finalizeRun() {},
      async loadRun() {
        return undefined
      },
      async loadAllRuns() {
        return []
      },
      async appendEvent(event) {
        calls.push({ op: 'appendEvent', runId: event.runId })
      },
      async listEvents() {
        return []
      },
      async saveAttachment() {},
      async listAttachments() {
        return []
      }
    }
    const tracker = new RunTracker(store)
    const snapshot = makeSnapshot('run-9', 'conv-9', '竞态顺序')
    await tracker.register({
      runId: 'run-9',
      queueId: 'queue-9',
      conversationId: 'conv-9',
      source: 'fixture',
      snapshot,
      controller: new AbortController()
    })
    tracker.publish(makeEvent('run-9', 'run.accepted'))

    const firstSave = calls.findIndex((call) => call.op === 'saveRun')
    const firstAppend = calls.findIndex((call) => call.op === 'appendEvent')
    expect(firstSave).toBeGreaterThanOrEqual(0)
    expect(firstAppend).toBeGreaterThan(firstSave)
  })
})

describe('runs live 事件订阅（内存存储）', () => {
  it('订阅只收后续 live 事件；历史回放经 listEvents 同步取回复用', async () => {
    const store = new MemoryRuntimeStore()
    const tracker = new RunTracker(store)
    const snapshot = makeSnapshot('run-1', 'conv-1', '测试问题')
    await tracker.register({ runId: 'run-1', queueId: 'queue-1', conversationId: 'conv-1', source: 'fixture', snapshot, controller: new AbortController() })

    tracker.publish(makeEvent('run-1', 'retrieval.completed'))
    tracker.publish(makeEvent('run-1', 'answer.delta'))

    const backlog = tracker.listEvents('run-1').map((event) => event.type)
    expect(backlog).toEqual(['retrieval.completed', 'answer.delta'])

    const live: string[] = []
    const off = tracker.subscribe('run-1', (event) => live.push((event as RunEvent).type))
    tracker.publish(makeEvent('run-1', 'heartbeat'))
    expect(live).toEqual(['heartbeat'])

    off()
    tracker.publish(makeEvent('run-1', 'answer.delta'))
    expect(live).toEqual(['heartbeat'])
  })

  it('终态事件广播后自动解绑；重复调用解绑函数幂等', async () => {
    const tracker = new RunTracker(new MemoryRuntimeStore())
    const snapshot = makeSnapshot('run-2', 'conv-2', '第二问')
    await tracker.register({ runId: 'run-2', queueId: 'queue-2', conversationId: 'conv-2', source: 'fixture', snapshot, controller: new AbortController() })

    const received: string[] = []
    const off = tracker.subscribe('run-2', (event) => received.push((event as RunEvent).type))
    tracker.publish(makeEvent('run-2', 'run.completed'))
    expect(received).toEqual(['run.completed'])

    tracker.publish(makeEvent('run-2', 'answer.delta'))
    expect(received).toEqual(['run.completed'])

    off()
    off()
  })

  it('内存存储往返：run / 事件 / 附件元数据落盘后可回读', async () => {
    const store = new MemoryRuntimeStore()
    const tracker = new RunTracker(store)
    const snapshot = makeSnapshot('run-3', 'conv-3', '第三问')
    await tracker.register({ runId: 'run-3', queueId: 'queue-3', conversationId: 'conv-3', source: 'fixture', snapshot, controller: new AbortController() })
    tracker.publish(makeEvent('run-3', 'retrieval.completed'))
    tracker.complete('run-3', [makeEvent('run-3', 'run.completed')], okPayload('run-3'), 'ok')

    const loaded = await store.loadRun('run-3')
    expect(loaded?.status).toBe('ok')
    expect(loaded?.payload?.trace.ans).toBe('测试回答[1]')

    const all = await store.loadAllRuns()
    expect(all).toHaveLength(1)

    const events = await store.listEvents('run-3')
    expect(events.map((event) => event.type)).toEqual(['retrieval.completed', 'run.completed'])

    const attachments = new AttachmentStore(() => new Date().toISOString(), store)
    const uploaded = attachments.upload({ name: '规范.md', sizeBytes: 2048 })
    expect(uploaded.ok).toBe(true)
    const listed = await attachments.list()
    expect(listed[0]).toMatchObject({ name: '规范.md', ext: 'md', storage: 'memory-fixture' })
  })
})
