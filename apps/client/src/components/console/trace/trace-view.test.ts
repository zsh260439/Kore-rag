import { describe, expect, it } from 'vitest'
import type { RunSummary } from '@kore/share-type'
import {
  formatPayload,
  formatStartedAt,
  modeLabelOf,
  statusLabelOf,
  statusToneOf,
  summarizeDetail,
  summarizeRow,
} from './trace-view'

const fullSummary: RunSummary = {
  runId: 'run-1',
  conversationId: 'conv-1',
  mode: 'agentic',
  think: true,
  processKind: 'reasoning',
  status: 'run',
  query: '  链路追踪怎么看  ',
  narrativeVersion: 'narrative-v1',
  startedAt: '2026-11-26T10:00:00.000Z',
  model: 'qwen-max',
}

describe('TRACE-VIEW-001 开始时间兜底', () => {
  it('null / 空串 / 非法时间均显示「—」，不编造时间', () => {
    expect(formatStartedAt(null)).toBe('—')
    expect(formatStartedAt('')).toBe('—')
    expect(formatStartedAt('not-a-date')).toBe('—')
  })

  it('合法时间返回非占位的本地化文本', () => {
    expect(formatStartedAt('2026-11-26T10:00:00.000Z')).not.toBe('—')
  })
})

describe('TRACE-VIEW-002 状态文案与语气派生', () => {
  it('已知状态映射中文文案，未知状态原样透传，空值兜底「—」', () => {
    expect(statusLabelOf(null)).toBe('—')
    expect(statusLabelOf('')).toBe('—')
    expect(statusLabelOf('run')).toBe('运行中')
    expect(statusLabelOf('ok')).toBe('完成')
    expect(statusLabelOf('err')).toBe('失败')
    expect(statusLabelOf('stopped')).toBe('已停止')
    expect(statusLabelOf('queued')).toBe('queued')
  })

  it('状态语气按已知状态分桶，其余归入 neutral', () => {
    expect(statusToneOf('run')).toBe('running')
    expect(statusToneOf('ok')).toBe('success')
    expect(statusToneOf('err')).toBe('danger')
    expect(statusToneOf('stopped')).toBe('neutral')
    expect(statusToneOf(null)).toBe('neutral')
    expect(statusToneOf('queued')).toBe('neutral')
  })
})

describe('TRACE-VIEW-003 模式文案派生', () => {
  it('rag / agentic 映射标签，其余空值兜底「—」', () => {
    expect(modeLabelOf('rag')).toBe('RAG')
    expect(modeLabelOf('agentic')).toBe('Agentic')
    expect(modeLabelOf(null)).toBe('—')
    expect(modeLabelOf('')).toBe('—')
  })
})

describe('TRACE-VIEW-004 payload 序列化', () => {
  it('payload 为 null 时返回空串，不渲染空代码块', () => {
    expect(formatPayload(null)).toBe('')
  })

  it('对象按两空格缩进序列化为可读 JSON 文本', () => {
    const payload = { trace: { id: 't-1' }, hits: [1, 2] }
    expect(formatPayload(payload)).toBe(JSON.stringify(payload, null, 2))
    expect(() => JSON.parse(formatPayload(payload))).not.toThrow()
  })
})

describe('TRACE-VIEW-005 列表行映射', () => {
  it('透传真实字段并派生模式 / 状态 / 时间展示', () => {
    const row = summarizeRow(fullSummary)
    expect(row.runId).toBe('run-1')
    expect(row.query).toBe('链路追踪怎么看')
    expect(row.modeLabel).toBe('Agentic')
    expect(row.think).toBe(true)
    expect(row.status).toBe('run')
    expect(row.statusLabel).toBe('运行中')
    expect(row.statusTone).toBe('running')
    expect(row.model).toBe('qwen-max')
    expect(row.startedAt).not.toBe('—')
  })

  it('query / model / startedAt 为空时兜底「—」，不编造展示值', () => {
    const row = summarizeRow({
      ...fullSummary,
      query: '   ',
      model: null,
      startedAt: null,
      mode: 'rag',
      status: 'err',
      think: false,
    })
    expect(row.query).toBe('—')
    expect(row.model).toBe('—')
    expect(row.startedAt).toBe('—')
    expect(row.modeLabel).toBe('RAG')
    expect(row.statusLabel).toBe('失败')
    expect(row.statusTone).toBe('danger')
    expect(row.think).toBe(false)
  })
})

describe('TRACE-VIEW-006 详情映射', () => {
  it('status 与 payload 均为空时判定无数据，文案诚实兜底', () => {
    const detail = summarizeDetail('run-1', { status: null, payload: null })
    expect(detail.runId).toBe('run-1')
    expect(detail.hasData).toBe(false)
    expect(detail.statusLabel).toBe('—')
    expect(detail.statusTone).toBe('neutral')
    expect(detail.payloadText).toBe('')
  })

  it('仅有状态时仍判定有数据，payload 文本为空', () => {
    const detail = summarizeDetail('run-2', { status: 'ok', payload: null })
    expect(detail.hasData).toBe(true)
    expect(detail.statusLabel).toBe('完成')
    expect(detail.payloadText).toBe('')
  })

  it('状态与 payload 齐备时序列化负载并保留状态派生', () => {
    const payload = { query: { raw: '温度要求' } }
    const detail = summarizeDetail('run-3', { status: 'err', payload })
    expect(detail.hasData).toBe(true)
    expect(detail.statusLabel).toBe('失败')
    expect(detail.statusTone).toBe('danger')
    expect(detail.payloadText).toBe(JSON.stringify(payload, null, 2))
  })
})
