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

describe('RUN-EVENT-003 引用归约', () => {
  it('citations.ready 把真实引用字段落到消息模型，citationErrors 原样保留', () => {
    const message = assistantMessage()

    applyRunEvent(
      message,
      event(1, 'citations.ready', {
        citations: [
          {
            n: 1,
            documentName: '冷链SOP.pdf',
            chunkId: 'c1',
            documentId: 'd1',
            revisionId: 'r1',
            indexVersionId: 'idx-7',
            page: null,
            section: '2.1 温度要求',
            text: '冷链药品运输温度必须保持在 2-8 摄氏度。'
          },
          {
            n: 2,
            chunkId: 'c3',
            documentId: 'd2',
            revisionId: 'r2',
            indexVersionId: 'idx-7',
            page: 3,
            section: '1 预冷',
            text: '装车前必须预冷至规定区间。'
          }
        ],
        citationErrors: ['DANGLING_CITATION:[[3]]']
      })
    )

    expect(message.citations).toHaveLength(2)
    expect(message.citations?.[0]).toMatchObject({
      n: 1,
      documentName: '冷链SOP.pdf',
      chunkId: 'c1',
      documentId: 'd1',
      revisionId: 'r1',
      indexVersionId: 'idx-7',
      page: null,
      section: '2.1 温度要求',
      text: '冷链药品运输温度必须保持在 2-8 摄氏度。'
    })
    expect(message.citations?.[1]?.page).toBe(3)
    expect(message.citationErrors).toEqual(['DANGLING_CITATION:[[3]]'])
  })

  it('缺失字段落 null，非法条目与非字符串错误被剔除，不补造占位值', () => {
    const message = assistantMessage()

    applyRunEvent(
      message,
      event(1, 'citations.ready', {
        citations: [
          { n: 2, section: '1 预冷' },
          null,
          'c-3',
          { n: 0 },
          { n: 'x', chunkId: 'c9' }
        ],
        citationErrors: ['DANGLING_CITATION:[[3]]', 42, '   ']
      })
    )

    expect(message.citations).toEqual([
      {
        n: 2,
        documentName: null,
        chunkId: null,
        documentId: null,
        revisionId: null,
        indexVersionId: null,
        page: null,
        section: '1 预冷',
        text: null,
        score: null
      }
    ])
    expect(message.citationErrors).toEqual(['DANGLING_CITATION:[[3]]'])
  })

  it('没有引用事件时消息不产生引用位，渲染层无列表可挂', () => {
    const message = assistantMessage()

    applyRunEvent(message, event(1, 'answer.delta', { text: '未检索到相关证据。' }))
    applyRunEvent(message, event(2, 'run.completed', { status: 'ok' }))

    expect(message.citations).toBeUndefined()
    expect(message.citationErrors).toBeUndefined()
  })

  it('run.completed 终态 payload 内嵌 citations/citationErrors 同样落位', () => {
    const message = assistantMessage()

    applyRunEvent(
      message,
      event(1, 'run.completed', {
        status: 'ok',
        payload: {
          citations: [
            { n: 1, chunkId: 'c1', documentId: 'd1', revisionId: 'r1', indexVersionId: 'idx-7', page: null, section: '2.1 温度要求', text: '温度保持 2-8 摄氏度。' }
          ],
          citationErrors: []
        }
      })
    )

    expect(message.status).toBe('ok')
    expect(message.citations).toHaveLength(1)
    expect(message.citationErrors).toEqual([])
  })

  it('终态空引用不覆盖 citations.ready 已落的真实引用', () => {
    const message = assistantMessage()

    applyRunEvent(
      message,
      event(1, 'citations.ready', {
        citations: [{ n: 1, chunkId: 'c1', documentId: 'd1', revisionId: 'r1', indexVersionId: 'idx-7', page: null, section: '2.1 温度要求', text: '温度保持 2-8 摄氏度。' }],
        citationErrors: []
      })
    )
    applyRunEvent(message, event(2, 'run.completed', { status: 'ok', payload: { citations: [], citationErrors: [] } }))

    expect(message.citations).toHaveLength(1)
    expect(message.citationErrors).toEqual([])
  })
})
