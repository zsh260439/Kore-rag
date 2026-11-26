import { describe, expect, it } from 'vitest'
import type {
  ConsoleStats,
  KnowledgeBaseStats,
  KnowledgeBaseSummary,
  KnowledgeDocumentSummary,
} from '@kore/share-type'
import {
  formatCount,
  formatDateTime,
  formatGeneratedAt,
  statusLabel,
  toDetailCards,
  toDocRows,
  toKbRows,
  toOverviewCards,
} from './kb-mappers'

const overviewStats: ConsoleStats = {
  knowledgeBaseCount: 1,
  documentCount: 30,
  chunkCount: 30,
  indexVersionCount: 1,
  documents: { indexed: 30, processing: 0, failed: 0 },
  generatedAt: '2026-11-26T10:00:00.000Z',
}

const detailStats: KnowledgeBaseStats = {
  kbId: 'kb-1',
  documentCount: 12,
  chunkCount: 88,
  indexVersionCount: 2,
  documents: { indexed: 12, processing: 0, failed: 0, deleted: 1 },
  indexVersions: [],
}

describe('KBCONSOLE-001 概览统计卡映射', () => {
  it('stats 为 null 时四张卡数值全部为 null（UI 显示「—」，不伪造数据）', () => {
    expect(toOverviewCards(null)).toEqual([
      { key: 'kb', label: '知识库', value: null },
      { key: 'doc', label: '文档', value: null },
      { key: 'chunk', label: '片段', value: null },
      { key: 'index', label: '索引版本', value: null },
    ])
  })

  it('stats 存在时按真实计数映射四张卡', () => {
    expect(toOverviewCards(overviewStats)).toEqual([
      { key: 'kb', label: '知识库', value: 1 },
      { key: 'doc', label: '文档', value: 30 },
      { key: 'chunk', label: '片段', value: 30 },
      { key: 'index', label: '索引版本', value: 1 },
    ])
  })
})

describe('KBCONSOLE-002 单 KB 详情统计卡映射', () => {
  it('stats 为 null 时三张卡数值全部为 null', () => {
    expect(toDetailCards(null)).toEqual([
      { key: 'doc', label: '文档', value: null },
      { key: 'chunk', label: '片段', value: null },
      { key: 'index', label: '索引版本', value: null },
    ])
  })

  it('stats 存在时按真实计数映射', () => {
    expect(toDetailCards(detailStats)).toEqual([
      { key: 'doc', label: '文档', value: 12 },
      { key: 'chunk', label: '片段', value: 88 },
      { key: 'index', label: '索引版本', value: 2 },
    ])
  })
})

describe('KBCONSOLE-003 计数与时间展示兜底', () => {
  it('formatCount：null/undefined 显示「—」，数字走千分位', () => {
    expect(formatCount(null)).toBe('—')
    expect(formatCount(undefined)).toBe('—')
    expect(formatCount(0)).toBe('0')
    expect(formatCount(1234)).toBe('1,234')
  })

  it('formatDateTime：空值/非法时间显示「—」，合法时间返回非占位文本', () => {
    expect(formatDateTime(null)).toBe('—')
    expect(formatDateTime('')).toBe('—')
    expect(formatDateTime('not-a-date')).toBe('—')
    expect(formatDateTime('2026-11-26T10:00:00.000Z')).not.toBe('—')
  })

  it('formatGeneratedAt：无时间戳时返回不可用文案，不编造更新时间', () => {
    expect(formatGeneratedAt(null)).toBe('统计暂不可用')
    expect(formatGeneratedAt('')).toBe('统计暂不可用')
    expect(formatGeneratedAt('2026-11-26T10:00:00.000Z')).toContain('更新于')
  })
})

describe('KBCONSOLE-004 状态文案派生', () => {
  it('已知状态映射中文文案，未知状态原样保留，空值显示「—」', () => {
    expect(statusLabel('active')).toBe('启用')
    expect(statusLabel('indexed')).toBe('已索引')
    expect(statusLabel('processing')).toBe('处理中')
    expect(statusLabel('dirty')).toBe('待索引')
    expect(statusLabel('failed')).toBe('失败')
    expect(statusLabel('deleted')).toBe('已删除')
    expect(statusLabel('ready')).toBe('就绪')
    expect(statusLabel('weird')).toBe('weird')
    expect(statusLabel('')).toBe('—')
  })
})

const kbSummary: KnowledgeBaseSummary = {
  id: 'kb-1',
  name: '示例知识库',
  status: 'active',
  createdAt: '2026-11-20T09:00:00.000Z',
  updatedAt: '2026-11-26T10:00:00.000Z',
}

describe('KBCONSOLE-005 KB 列表行映射', () => {
  it('空列表返回空数组', () => {
    expect(toKbRows([])).toEqual([])
  })

  it('透传真实字段并派生状态文案与更新时间', () => {
    const [row] = toKbRows([kbSummary])
    expect(row.id).toBe('kb-1')
    expect(row.name).toBe('示例知识库')
    expect(row.status).toBe('active')
    expect(row.statusLabel).toBe('启用')
    expect(row.updatedLabel).not.toBe('—')
  })
})

const docSummary: KnowledgeDocumentSummary = {
  id: 'doc-1',
  knowledgeBaseId: 'kb-1',
  name: '使用手册.pdf',
  ext: 'pdf',
  status: 'indexed',
  chunkCount: 12,
  createdAt: '2026-11-21T09:00:00.000Z',
  updatedAt: '2026-11-22T09:00:00.000Z',
}

describe('KBCONSOLE-006 文档列表行映射', () => {
  it('空列表返回空数组', () => {
    expect(toDocRows([])).toEqual([])
  })

  it('透传真实字段，ext 为 null 时兜底「—」', () => {
    const [row] = toDocRows([docSummary])
    expect(row.id).toBe('doc-1')
    expect(row.name).toBe('使用手册.pdf')
    expect(row.ext).toBe('pdf')
    expect(row.statusLabel).toBe('已索引')
    expect(row.chunkCount).toBe(12)
    expect(row.updatedLabel).not.toBe('—')
  })

  it('文档无扩展名时 ext 显示「—」，不编造后缀', () => {
    const [row] = toDocRows([{ ...docSummary, ext: null }])
    expect(row.ext).toBe('—')
  })
})
