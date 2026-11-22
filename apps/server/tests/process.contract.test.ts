import { describe, expect, it } from 'vitest'
import { DEFAULT_RETRIEVAL_CONFIG } from '../src/modules/retrieval/retrieval.constants.js'
import { RetrievalService } from '../src/modules/retrieval/retrieval.service.js'
import { createFixedPlan } from '../src/modules/query/fixed-plan.js'
import { rewriteOnce } from '../src/modules/query/rewrite.service.js'
import { RagRunExecutor } from '../src/modules/runs/rag-run-executor.js'
import type { Planner } from '../src/modules/runs/rag-run-executor.js'
import { projectProcess } from '../src/modules/runs/process-narrative.js'
import type { RunEvent } from '../src/modules/runs/run-event-writer.js'
import { CORPUS } from './fixtures/corpus.js'
import { createPort } from './fixtures/retrieval-port.js'
import { createGenerator } from './fixtures/generator.js'
import { createClock } from './fixtures/clock.js'
import { makeSnapshot } from './fixtures/snapshot.js'

function createHarness() {
  const clock = createClock()
  const retrieval = new RetrievalService(createPort(CORPUS), { nowMs: () => clock.nowMs() })
  const generator = createGenerator(['按规范，冷链药品运输温度应保持在 2-8 摄氏度[1]。', '超温需隔离并记录。'])
  const planner: Planner = (input, rewrittenQuery) => createFixedPlan(input, rewrittenQuery)
  const executor = new RagRunExecutor({
    retrieval,
    generator,
    planner,
    rewrite: rewriteOnce,
    config: DEFAULT_RETRIEVAL_CONFIG,
    now: () => clock.now(),
    nowMs: () => clock.nowMs()
  })

  return { executor, generator }
}

describe('PROC-001 三点出现（RAG think=false）', () => {
  it('不产生任何思考叙述或 reasoning 事件，过程区只有三点', async () => {
    const { executor } = createHarness()
    const execution = await executor.execute(makeSnapshot({ think: false }), new AbortController().signal)

    expect(execution.payload.processKind).toBe('dots')
    expect(execution.payload.narrativeVersion).toBeNull()
    expect(execution.events.some((event) => event.type === 'process.narrative')).toBe(false)
    expect(execution.events.some((event) => event.type.startsWith('reasoning'))).toBe(false)
  })
})

describe('PROC-002 三点消失', () => {
  it('首个 answer.delta 到达前沿用三点，到达后立即卸载且无最短伪时长', async () => {
    const { executor } = createHarness()
    const execution = await executor.execute(makeSnapshot({ think: false }), new AbortController().signal)
    const firstAnswerIndex = execution.events.findIndex((event) => event.type === 'answer.delta')
    const beforeFirstDelta = execution.events.slice(0, firstAnswerIndex)
    const throughFirstDelta = execution.events.slice(0, firstAnswerIndex + 1)

    expect(firstAnswerIndex).toBeGreaterThan(0)
    expect(projectProcess(beforeFirstDelta, 'dots').showDots).toBe(true)
    expect(projectProcess(throughFirstDelta, 'dots').showDots).toBe(false)
    expect(projectProcess(execution.events, 'dots').phase).toBe('done')
  })
})

describe('PROC-003 三点异常终态', () => {
  it('stop 且无 answer token 时不无限抖动', async () => {
    const controller = new AbortController()
    controller.abort()
    const { executor } = createHarness()
    const execution = await executor.execute(makeSnapshot({ think: false }), controller.signal)
    const view = projectProcess(execution.events, 'dots')

    expect(view.showDots).toBe(false)
    expect(view.phase).toBe('stopped')
  })
})

describe('PROC-004 模板事实一致', () => {
  it('每个叙述数字都能在真实 span/facts 中找到依据', async () => {
    const { executor } = createHarness()
    const execution = await executor.execute(makeSnapshot({ think: true }), new AbortController().signal)
    const narratives = execution.events.filter((event) => event.type === 'process.narrative')

    expect(narratives.length).toBeGreaterThan(0)

    for (const event of narratives) {
      const facts = event.data.facts as { candidateCount: number; keptCount: number }
      const text = String(event.data.text)

      expect(event.data.narrativeVersion).toBe('narrative-v1')
      expect(event.data.spanId).toBeTypeOf('string')
      expect(text).toContain(String(facts.candidateCount))
      expect(text).toContain(String(facts.keptCount))
      expect(facts.candidateCount).toBe(execution.payload.trace.candidateCount)
      expect(facts.keptCount).toBe(execution.payload.trace.kept)
    }
  })

  it('think=true 时 payload 的 narrativeVersion 与事件一致', async () => {
    const { executor } = createHarness()
    const execution = await executor.execute(makeSnapshot({ think: true }), new AbortController().signal)

    expect(execution.payload.processKind).toBe('template')
    expect(execution.payload.narrativeVersion).toBe('narrative-v1')
  })
})

describe('PROC-005 历史回放', () => {
  it('持久化事件重放后，叙述与答案与实时一致', async () => {
    const { executor } = createHarness()
    const execution = await executor.execute(makeSnapshot({ think: true }), new AbortController().signal)
    const live = projectProcess(execution.events, execution.payload.processKind)
    const replayed = projectProcess(
      JSON.parse(JSON.stringify(execution.events)) as RunEvent[],
      execution.payload.processKind
    )

    expect(replayed).toEqual(live)
    expect(replayed.answerText).toBe(execution.payload.trace.ans)
    expect(replayed.narrativeText.length).toBeGreaterThan(0)
  })
})

describe('PROC-006 通道隔离', () => {
  it('思考文本不进入答案，答案不进入思考区', async () => {
    const { executor } = createHarness()
    const execution = await executor.execute(makeSnapshot({ think: true }), new AbortController().signal)
    const view = projectProcess(execution.events, execution.payload.processKind)

    expect(view.answerText).not.toContain(view.narrativeText)
    expect(view.narrativeText).not.toContain('2-8 摄氏度')
    expect(execution.payload.trace.ans).toBe(view.answerText)
    expect(execution.payload.agentic).toBeNull()
  })
})
