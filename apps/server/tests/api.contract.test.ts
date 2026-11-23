import { describe, expect, it } from 'vitest'
import { NARRATIVE_VERSION } from '@kore/share-type'
import { CURRENT_API_VERSION, parseSendMessage, queueSnapshotOf } from '@kore/share-type'
import type { SendMessageBody, SendMessageContext } from '@kore/share-type'

const context: SendMessageContext = {
  apiVersion: CURRENT_API_VERSION,
  conversationId: 'conv-1',
  runId: 'run-1',
  configVersion: 12,
  indexVersions: ['idx-7'],
  promptVersion: 'prompt-v1'
}

function body(overrides: Partial<SendMessageBody> = {}): SendMessageBody {
  return {
    clientMessageId: 'msg-1',
    query: '冷链药品运输温度要求',
    kbIds: ['kb-1'],
    documentIds: [],
    attachments: [],
    clientConfigVersion: 12,
    ...overrides
  }
}

describe('API-001 缺省值与快照回显', () => {
  it('省略 mode/think 时按显式 API 版本补 rag/false，并回显实际快照', () => {
    const result = parseSendMessage(body(), context)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.snapshot.mode).toBe('rag')
    expect(result.snapshot.think).toBe(false)
    expect(result.snapshot.web).toBe(false)
    expect(result.snapshot.rewrite).toBe(false)
    expect(result.snapshot.narrativeVersion).toBeNull()
    expect(result.snapshot.configVersion).toBe(12)
    expect(result.snapshot.indexVersions).toEqual(['idx-7'])
  })

  it('显式 think=true 时保留 template 叙事版本，其余选项不被动过', () => {
    const result = parseSendMessage(body({ mode: 'rag', think: true, web: true, rewrite: true }), context)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.snapshot.think).toBe(true)
    expect(result.snapshot.web).toBe(true)
    expect(result.snapshot.rewrite).toBe(true)
    expect(result.snapshot.narrativeVersion).toBe(NARRATIVE_VERSION)
  })

  it('请求里的 kbIds/documentIds 被原样记进快照，不去猜', () => {
    const result = parseSendMessage(body({ kbIds: [], documentIds: ['doc-9'] }), context)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.snapshot.kbIds).toEqual([])
    expect(result.snapshot.documentIds).toEqual(['doc-9'])
  })
})

describe('API-002 非法组合与输入', () => {
  it('agentic + think=false 返回 400 INVALID_RUN_OPTIONS，不静默修正', () => {
    const result = parseSendMessage(body({ mode: 'agentic', think: false }), context)

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.status).toBe(400)
    expect(result.code).toBe('INVALID_RUN_OPTIONS')
  })

  it('agentic 省略 think 时不替客户端补 true', () => {
    const result = parseSendMessage(body({ mode: 'agentic' }), context)

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe('INVALID_RUN_OPTIONS')
  })

  it('空 query 返回 400 INVALID_INPUT', () => {
    const result = parseSendMessage(body({ query: '   ' }), context)

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe('INVALID_INPUT')
  })
})

describe('API-003 排队快照', () => {
  it('排队项带 mode/think/processKind，与 run 快照一致', () => {
    const parsed = parseSendMessage(body({ mode: 'rag', think: true }), context)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const queued = queueSnapshotOf(parsed.snapshot, {
      queueId: 'q-1',
      status: 'wait',
      position: 2,
      enqueuedAt: '2026-11-23T08:30:00.000Z'
    })

    expect(queued).toMatchObject({
      queueId: 'q-1',
      conversationId: 'conv-1',
      runId: 'run-1',
      status: 'wait',
      position: 2,
      mode: 'rag',
      think: true,
      processKind: 'template'
    })
  })

  it('agentic 快照的排队项 processKind 为 reasoning', () => {
    const parsed = parseSendMessage(body({ mode: 'agentic', think: true }), context)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const queued = queueSnapshotOf(parsed.snapshot, {
      queueId: 'q-2',
      status: 'run',
      position: 1,
      enqueuedAt: '2026-11-23T08:31:00.000Z'
    })

    expect(queued.processKind).toBe('reasoning')
    expect(queued.mode).toBe('agentic')
  })
})
