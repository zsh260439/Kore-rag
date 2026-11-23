import { describe, expect, it } from 'vitest'
import type { ProcessKind } from '@kore/share-type'
import type { ThreadMessage } from '../types/thread'
import type { RunEventEnvelope } from './chat-transport'
import { applyRunEvent } from './run-events'

function assistantMessage(kind: ProcessKind = 'dots'): ThreadMessage {
  return {
    id: 'm-a',
    role: 'assistant',
    at: '09:20',
    text: '',
    status: 'run',
    process: { kind, narrative: '', hasAnswerDelta: false }
  }
}

function event(seq: number, type: string, data: Record<string, unknown>): RunEventEnvelope {
  return { v: 1, runId: 'run-1', seq, type, occurredAt: '2026-11-23T00:00:00.000Z', data }
}

describe('RUN-EVENT-001 process.narrative 归约', () => {
  it('SPEC 形状事件（无 kind 字段）只写过程文案，过程 kind 保持快照派生值', () => {
    const message = assistantMessage('dots')

    applyRunEvent(
      message,
      event(1, 'process.narrative', {
        narrativeId: 'narrative-run-1-1',
        narrativeVersion: 'narrative-v1',
        spanId: 'span-1',
        text: '正在比对证据条目…',
        facts: { route: 'knowledge', candidateCount: 3, keptCount: 3, gate: 'pass', documentNames: ['冷链SOP'] }
      })
    )

    expect(message.process?.narrative).toBe('正在比对证据条目…')
    expect(message.process?.kind).toBe('dots')
  })

  it('事件携带陈旧 kind 字段也不被采纳，过程 kind 不从事件反推', () => {
    const message = assistantMessage('dots')

    applyRunEvent(message, event(1, 'process.narrative', { kind: 'template', text: '模板文案' }))

    expect(message.process?.kind).toBe('dots')
    expect(message.process?.narrative).toBe('模板文案')
  })
})

describe('RUN-EVENT-002 正文与终态归约', () => {
  it('answer.delta 累加正文并标记已出答案', () => {
    const message = assistantMessage()

    applyRunEvent(message, event(1, 'answer.delta', { text: '偏差记录' }))
    applyRunEvent(message, event(2, 'answer.delta', { text: '需要留编号。' }))

    expect(message.text).toBe('偏差记录需要留编号。')
    expect(message.process?.hasAnswerDelta).toBe(true)
  })

  it('三种终态分别映射 ok / stopped / err', () => {
    const completed = assistantMessage()
    applyRunEvent(completed, event(1, 'run.completed', { status: 'ok' }))
    expect(completed.status).toBe('ok')

    const cancelled = assistantMessage()
    applyRunEvent(cancelled, event(1, 'run.cancelled', { status: 'stopped' }))
    expect(cancelled.status).toBe('stopped')

    const failed = assistantMessage()
    applyRunEvent(
      failed,
      event(1, 'run.failed', {
        status: 'err',
        error: { code: 'EMPTY_MODEL_RESPONSE', message: 'provider 返回空回答', stage: '生成', details: null, requestId: null, spanId: 'span-1' }
      })
    )
    expect(failed.status).toBe('err')
    expect(failed.error?.code).toBe('EMPTY_MODEL_RESPONSE')
  })
})
