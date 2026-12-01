import { describe, expect, it } from 'vitest'
import type { RunSnapshot } from '@kore/share-type'
import { DEFAULT_RETRIEVAL_CONFIG } from '../src/modules/retrieval/retrieval.constants.js'
import { RetrievalService } from '../src/modules/retrieval/retrieval.service.js'
import type { RetrievalConfig } from '../src/modules/retrieval/retrieval.types.js'
import { createFixedPlan } from '../src/modules/query/fixed-plan.js'
import { rewriteOnce } from '../src/modules/query/rewrite.service.js'
import { RagRunExecutor } from '../src/modules/runs/rag-run-executor.js'
import type { AnswerGenerator, Planner } from '../src/modules/runs/rag-run-executor.js'
import { RunEventWriter } from '../src/modules/runs/run-event-writer.js'
import { TERMINAL_EVENT_TYPES } from '../src/modules/runs/run-event-writer.js'
import { RunQueue } from '../src/modules/chat/run-queue.js'
import { CORPUS } from './fixtures/corpus.js'
import { createPort } from './fixtures/retrieval-port.js'
import { createGenerator } from './fixtures/generator.js'
import { createClock } from './fixtures/clock.js'
import { makeSnapshot } from './fixtures/snapshot.js'

function createHarness(
  overrides: { generator?: AnswerGenerator; config?: Partial<RetrievalConfig>; corpus?: typeof CORPUS } = {}
) {
  const clock = createClock()
  const port = createPort(overrides.corpus ?? CORPUS)
  const retrieval = new RetrievalService(port, { nowMs: () => clock.nowMs() })
  const generator = overrides.generator ?? createGenerator(['按规范，冷链药品运输温度应保持在 2-8 摄氏度[1]。'])
  let plannerCalls = 0
  const planner: Planner = (input, rewrittenQuery) => {
    plannerCalls += 1
    return createFixedPlan(input, rewrittenQuery)
  }
  const executor = new RagRunExecutor({
    retrieval,
    generator,
    planner,
    rewrite: rewriteOnce,
    config: { ...DEFAULT_RETRIEVAL_CONFIG, ...overrides.config },
    now: () => clock.now(),
    nowMs: () => clock.nowMs()
  })

  return { executor, generator, port, clock, plannerCalls: () => plannerCalls }
}

describe('RAG-008 流终态与事件序号', () => {
  it('stage.started/completed 成对覆盖四个阶段，payload.stages 与事件一致', async () => {
    const { executor } = createHarness()
    const execution = await executor.execute(makeSnapshot(), new AbortController().signal)
    const started = execution.events.filter((event) => event.type === 'stage.started')
    const completed = execution.events.filter((event) => event.type === 'stage.completed')
    const names = ['prepare_run', 'rewrite_query', 'hybrid_retrieval', 'answer_generation']

    expect(started.map((event) => event.data.name)).toEqual(names)
    expect(completed.map((event) => event.data.name)).toEqual(names)
    started.forEach((event, index) => {
      expect(completed[index]?.data.span).toBe(event.data.span)
    })

    const stages = execution.payload.stages
    expect(stages.map((stage) => stage.name)).toEqual(names)
    expect(stages.map((stage) => stage.span)).toEqual(started.map((event) => event.data.span))
    for (const stage of stages) {
      expect(['ok', 'skipped', 'error']).toContain(stage.status)
      expect(stage.ms).not.toBeNull()
    }
  })

  it('seq 从 1 连续递增，终态唯一且位于末尾', async () => {
    const { executor } = createHarness()
    const execution = await executor.execute(makeSnapshot(), new AbortController().signal)

    expect(execution.events.map((event) => event.seq)).toEqual(
      execution.events.map((_, index) => index + 1)
    )
    expect(execution.events.filter((event) => TERMINAL_EVENT_TYPES.includes(event.type))).toHaveLength(1)
    expect(execution.events.at(-1)?.type).toBe('run.completed')

    const terminal = execution.events.at(-1)
    expect(terminal?.data.savedTextLength).toBe([...execution.payload.trace.ans].length)
    expect(terminal?.data.metrics).toEqual(execution.payload.trace.executionMetrics)
  })

  it('终态后禁止再写事件', () => {
    const clock = createClock()
    const writer = new RunEventWriter('run-x', () => clock.now())
    writer.emit('run.accepted', {})
    writer.emit('run.completed', { status: 'ok' })

    expect(() => writer.emit('answer.delta', { text: '迟到' })).toThrowError(/终态/)
    expect(writer.events.map((event) => event.seq)).toEqual([1, 2])
  })

  it('NDJSON 每行可解析且 runId 一致', () => {
    const clock = createClock()
    const writer = new RunEventWriter('run-x', () => clock.now())
    writer.emit('run.accepted', { mode: 'rag' })
    writer.emit('answer.delta', { text: 'a' })
    writer.emit('run.completed', { status: 'ok' })

    const lines = writer
      .ndjson()
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as { runId: string; seq: number })

    expect(lines).toHaveLength(3)
    expect(lines.every((line) => line.runId === 'run-x')).toBe(true)
    expect(lines.map((line) => line.seq)).toEqual([1, 2, 3])
  })
})

describe('RAG-009 停止', () => {
  it('abort 后保留已生成文本，run=stopped，终态为 run.cancelled', async () => {
    const controller = new AbortController()
    const generator = createGenerator(['第一段。', '第二段。', '第三段。'], {
      afterDelta: (index) => {
        if (index === 0) controller.abort()
      }
    })
    const { executor } = createHarness({ generator })
    const execution = await executor.execute(makeSnapshot(), controller.signal)

    expect(execution.payload.trace.status).toBe('stopped')
    expect(execution.payload.trace.ans).toBe('第一段。')
    expect(execution.payload.trace.stopEnum).toBe('cancelled')
    expect(execution.events.at(-1)?.type).toBe('run.cancelled')
    expect(execution.events.filter((event) => event.type === 'answer.delta')).toHaveLength(1)
  })

  it('未产生 answer token 时停止，不残留三点（进程投影见 PROC-003）', async () => {
    const controller = new AbortController()
    controller.abort()
    const { executor } = createHarness()
    const execution = await executor.execute(makeSnapshot(), controller.signal)

    expect(execution.payload.trace.status).toBe('stopped')
    expect(execution.payload.trace.ans).toBe('')
    expect(execution.events.filter((event) => event.type === 'answer.delta')).toHaveLength(0)
  })
})

describe('RAG-010 队列', () => {
  it('同会话串行：活跃期间不派发下一项，终态后按 position 派发', async () => {
    const clock = createClock()
    let sequence = 0
    const queue = new RunQueue({ now: () => clock.now(), idFactory: () => `q${(sequence += 1)}` })
    const first = queue.enqueue({
      conversationId: 'conv-1',
      query: '第一问',
      options: { mode: 'rag', think: false, web: false, rewrite: false },
      source: 'fixture',
      kbIds: ['kb-1'],
      configVersion: 3,
      indexVersions: ['idx-7'],
      promptVersion: 'prompt-v1'
    })
    const second = queue.enqueue({
      conversationId: 'conv-1',
      query: '第二问',
      options: { mode: 'rag', think: true, web: false, rewrite: false },
      source: 'fixture',
      kbIds: ['kb-1'],
      configVersion: 3,
      indexVersions: ['idx-7'],
      promptVersion: 'prompt-v1'
    })

    const dispatched = queue.dispatchNext('conv-1')
    if (dispatched === null) throw new Error('RAG-010: 首个等待项必须可派发')

    expect(dispatched.queueId).toBe(first.queueId)
    expect(queue.hasActive('conv-1')).toBe(true)
    expect(queue.dispatchNext('conv-1')).toBeNull()

    const { executor } = createHarness()
    await executor.execute(dispatched.snapshot, new AbortController().signal)
    queue.complete(dispatched.queueId)

    expect(queue.dispatchNext('conv-1')?.queueId).toBe(second.queueId)
    expect(queue.list('conv-1').map((item) => item.snapshot.query)).toEqual(['第二问'])
  })

  it('终态项从队列移除，长期运行不累积已完成 run', () => {
    const clock = createClock()
    const queue = new RunQueue({ now: () => clock.now(), idFactory: () => 'q-leak' })
    const queued = queue.enqueue({
      conversationId: 'conv-1',
      query: '一次性问题',
      options: { mode: 'rag', think: false, web: false, rewrite: false },
      source: 'fixture',
      kbIds: ['kb-1'],
      configVersion: 3,
      indexVersions: ['idx-7'],
      promptVersion: 'prompt-v1'
    })

    queue.dispatchNext('conv-1')
    queue.complete(queued.queueId)

    expect(queue.list('conv-1')).toEqual([])
    expect(queue.hasActive('conv-1')).toBe(false)
  })

  it('出队后新入队仍排在等待项之后，不因 position 复用而插队', () => {
    const clock = createClock()
    let sequence = 0
    const queue = new RunQueue({ now: () => clock.now(), idFactory: () => `q${(sequence += 1)}` })
    const input = (query: string) => ({
      conversationId: 'conv-1',
      query,
      options: { mode: 'rag' as const, think: false, web: false, rewrite: false },
      source: 'fixture' as const,
      kbIds: ['kb-1'],
      configVersion: 3,
      indexVersions: ['idx-7'],
      promptVersion: 'prompt-v1'
    })

    const first = queue.enqueue(input('第一问'))
    const second = queue.enqueue(input('第二问'))
    queue.dispatchNext('conv-1')
    queue.complete(first.queueId)
    const third = queue.enqueue(input('第三问'))

    expect(queue.list('conv-1').map((item) => item.snapshot.query)).toEqual(['第二问', '第三问'])
    expect(third.position).toBeGreaterThan(second.position)
  })

  it('插话只入队并标记下一轮，不抢占活跃 run', () => {
    const clock = createClock()
    const queue = new RunQueue({ now: () => clock.now(), idFactory: () => 'q-steer' })
    const running = queue.enqueue({
      conversationId: 'conv-1',
      query: '正在跑的问题',
      options: { mode: 'rag', think: false, web: false, rewrite: false },
      source: 'fixture',
      kbIds: ['kb-1'],
      configVersion: 3,
      indexVersions: ['idx-7'],
      promptVersion: 'prompt-v1'
    })
    queue.dispatchNext('conv-1')
    const steer = queue.enqueue({
      conversationId: 'conv-1',
      query: '补充一句',
      options: { mode: 'rag', think: false, web: false, rewrite: false },
      source: 'fixture',
      kbIds: ['kb-1'],
      configVersion: 3,
      indexVersions: ['idx-7'],
      promptVersion: 'prompt-v1',
      steer: true
    })

    expect(steer.steer).toBe(true)
    expect(steer.status).toBe('wait')
    expect(queue.hasActive('conv-1')).toBe(true)
    expect(running.snapshot.query).toBe('正在跑的问题')
    expect(queue.dispatchNext('conv-1')).toBeNull()
  })

  it('默认 runId 跨实例唯一：进程重启后不会复用旧主键', () => {
    const clock = createClock()
    const before = new RunQueue({ now: () => clock.now() })
    const after = new RunQueue({ now: () => clock.now() })
    const input = {
      conversationId: 'conv-1',
      query: '重启前后各一问',
      options: { mode: 'rag' as const, think: false, web: false, rewrite: false },
      source: 'fixture' as const,
      kbIds: ['kb-1'],
      configVersion: 3,
      indexVersions: ['idx-7'],
      promptVersion: 'prompt-v1'
    }

    const first = before.enqueue(input)
    const second = after.enqueue(input)

    expect(first.snapshot.runId).not.toBe(second.snapshot.runId)
    expect(first.snapshot.runId).toMatch(/^run-queue-[0-9a-f-]{36}$/)
  })
})

describe('RAG-001/002 执行器维度', () => {
  it('同一快照只创建一次计划，计划 ID 稳定', async () => {
    const { executor, plannerCalls } = createHarness()
    const snapshot: RunSnapshot = makeSnapshot()
    const execution = await executor.execute(snapshot, new AbortController().signal)
    const planEvent = execution.events.find((event) => event.type === 'route.decided')

    expect(plannerCalls()).toBe(1)
    expect(planEvent?.data.planId).toMatch(/^plan-[0-9a-f]{10}$/)
    expect(execution.payload.retrieval.attempts).toHaveLength(1)
    expect(execution.payload.retrieval.candidateLimit).toBe(24)
    expect(execution.payload.trace.executionMetrics.retrievalAttempts).toBe(1)
    expect(execution.payload.trace.executionMetrics.agentToolCalls).toBe(0)
    expect(execution.payload.trace.executionMetrics.selfCheckCount).toBe(0)
  })

  it('direct 路由不检索，attempts=0，未执行检索的指标为 null 而非 0', async () => {
    const { executor, port } = createHarness()
    const execution = await executor.execute(makeSnapshot({ query: '你好' }), new AbortController().signal)

    expect(port.calls).toEqual([])
    expect(execution.payload.retrieval.attempts).toEqual([])
    expect(execution.payload.trace.executionMetrics.retrievalAttempts).toBe(0)
    expect(execution.payload.trace.candidateCount).toBeNull()
    expect(execution.payload.trace.recalled).toBeNull()
    expect(execution.payload.trace.kept).toBeNull()
    expect(execution.payload.trace.drops).toBeNull()
    expect(execution.payload.retrieval.candidateLimit).toBeNull()
    expect(execution.payload.retrieval.candidateCount).toBeNull()
    expect(execution.payload.retrieval.recalled).toBeNull()
    expect(execution.payload.retrieval.kept).toBeNull()
    expect(execution.payload.retrieval.drops).toBeNull()
  })

  it('已执行检索但空召回时保留真实 0，不与 direct 的 null 混淆', async () => {
    const { executor, port } = createHarness({ corpus: [] })
    const execution = await executor.execute(makeSnapshot(), new AbortController().signal)

    expect(port.calls).toHaveLength(2)
    expect(execution.payload.retrieval.attempts).toHaveLength(1)
    expect(execution.payload.trace.executionMetrics.retrievalAttempts).toBe(1)
    expect(execution.payload.trace.candidateCount).toBe(0)
    expect(execution.payload.trace.recalled).toBe(0)
    expect(execution.payload.trace.kept).toBe(0)
    expect(execution.payload.trace.drops).toEqual({ low_score: 0, duplicate: 0, budget: 0 })
    expect(execution.payload.retrieval.candidateLimit).toBe(24)
    expect(execution.payload.retrieval.drops).toEqual({ low_score: 0, duplicate: 0, budget: 0 })
  })
})

describe('RAG-009b 中止与失败终态', () => {
  function createPortWithGate() {
    let release: () => void = () => undefined
    const opened = new Promise<void>((resolve) => {
      release = resolve
    })
    const port = {
      bm25: async () => {
        await opened
        return []
      },
      vector: async () => {
        await opened
        return []
      }
    }

    return { port, release: () => release() }
  }

  it('检索中被 abort：不抛错、无 answer、终态为 run.cancelled', async () => {
    const { port, release } = createPortWithGate()
    const clock = createClock()
    const retrieval = new RetrievalService(port, { nowMs: () => clock.nowMs() })
    const executor = new RagRunExecutor({
      retrieval,
      generator: createGenerator(['不会执行']),
      planner: (input, rewrittenQuery) => createFixedPlan(input, rewrittenQuery),
      rewrite: rewriteOnce,
      config: DEFAULT_RETRIEVAL_CONFIG,
      now: () => clock.now(),
      nowMs: () => clock.nowMs()
    })
    const controller = new AbortController()
    const pending = executor.execute(makeSnapshot(), controller.signal)

    controller.abort()
    release()

    const execution = await pending

    expect(execution.payload.trace.status).toBe('stopped')
    expect(execution.payload.trace.ans).toBe('')
    expect(execution.events.at(-1)?.type).toBe('run.cancelled')
    expect(execution.events.some((event) => event.type === 'answer.delta')).toBe(false)
  })

  it('provider 返回空文本：run.failed + EMPTY_MODEL_RESPONSE', async () => {
    const { executor } = createHarness({ generator: createGenerator([]) })
    const execution = await executor.execute(makeSnapshot(), new AbortController().signal)

    expect(execution.payload.trace.status).toBe('err')
    expect(execution.payload.error?.code).toBe('EMPTY_MODEL_RESPONSE')
    expect(execution.payload.error?.stage).toBe('生成')
    expect(execution.events.at(-1)?.type).toBe('run.failed')
  })

  it('provider 中途抛错：已发 delta 保留为 ans，错误只进终态', async () => {
    const partial: AnswerGenerator = {
      async generate(input) {
        input.onDelta('已输出的第一段。')
        input.onDelta('已输出的第二段。')
        throw new Error('upstream 502')
      }
    }
    const { executor } = createHarness({ generator: partial })
    const execution = await executor.execute(makeSnapshot(), new AbortController().signal)

    expect(execution.payload.trace.ans).toBe('已输出的第一段。已输出的第二段。')
    expect(execution.payload.error?.code).toBe('PROVIDER_ERROR')
    expect(execution.payload.trace.ans).not.toContain('upstream 502')
    expect(execution.events.at(-1)?.type).toBe('run.failed')
  })

  it('未绑定 indexVersion 视为配置错误，不伪装成无证据', async () => {
    const { executor } = createHarness()
    const execution = await executor.execute(
      makeSnapshot({ indexVersions: [] }),
      new AbortController().signal
    )

    expect(execution.payload.trace.status).toBe('err')
    expect(execution.payload.error?.code).toBe('INVALID_INPUT')
    expect(execution.payload.trace.gate.status).not.toBe('blocked')
  })

  it('状态与终态事件一一对应', async () => {
    const { executor } = createHarness()
    const abortedController = new AbortController()
    abortedController.abort()
    const stopped = await executor.execute(makeSnapshot(), abortedController.signal)
    const { executor: okExecutor } = createHarness()
    const ok = await okExecutor.execute(makeSnapshot(), new AbortController().signal)

    expect(stopped.payload.trace.status).toBe('stopped')
    expect(stopped.events.at(-1)?.type).toBe('run.cancelled')
    expect(ok.payload.trace.status).toBe('ok')
    expect(ok.events.at(-1)?.type).toBe('run.completed')
  })
})
