import { describe, expect, it } from 'vitest'
import type { KnowledgeDocumentSummary } from '@kore/share-type'
import {
  countIndexed,
  documentRows,
  indexSubtitle,
  indexVersionRows,
  knowledgeSubtitle,
  sumChunks
} from './eval-data'

const docs: KnowledgeDocumentSummary[] = [
  {
    id: 'd1',
    knowledgeBaseId: 'kb-1',
    name: '冷链规范.md',
    ext: 'md',
    status: 'indexed',
    chunkCount: 12,
    charCount: 16800,
    sourceKind: 'text',
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-02T00:00:00.000Z',
  },
  {
    id: 'd2',
    knowledgeBaseId: 'kb-1',
    name: 'no-ext',
    ext: null,
    status: 'dirty',
    chunkCount: 0,
    charCount: null,
    sourceKind: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
]

describe('EVAL-DATA-001 文档库真实映射', () => {
  it('文档行保留真实名称/片段数，未索引状态映射为文案', () => {
    const rows = documentRows(docs)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      id: 'd1',
      name: '冷链规范.md',
      chunks: 12,
      indexed: true,
      updatedAt: '2026-11-02T00:00:00.000Z'
    })
    expect(rows[0].statusLabel).toBe('已索引')
    expect(rows[1]).toMatchObject({ id: 'd2', chunks: 0, indexed: false })
    expect(rows[1].statusLabel).toBe('未索引')
  })

  it('片段总数与已索引文档数来自真实字段，不做估算', () => {
    expect(sumChunks(docs)).toBe(12)
    expect(countIndexed(docs)).toBe(1)
  })

  it('空文档列表不补假行', () => {
    expect(documentRows([])).toEqual([])
    expect(sumChunks([])).toBe(0)
    expect(countIndexed([])).toBe(0)
  })
})

describe('EVAL-DATA-002 索引版本真实映射', () => {
  it('索引版本按创建时间倒序，当前项标记为最新一版', () => {
    const rows = indexVersionRows([
      {
        id: 'iv-1',
        label: 'kore-v1',
        createdAt: '2026-11-01T00:00:00.000Z',
        documentCount: 30,
        chunkCount: 30,
        status: 'ready',
        manifest: null,
      },
      {
        id: 'iv-2',
        label: 'kore-v2',
        createdAt: '2026-11-05T00:00:00.000Z',
        documentCount: 30,
        chunkCount: 0,
        status: 'dirty',
        manifest: null,
      },
    ])
    expect(rows.map((row) => row.label)).toEqual(['kore-v2', 'kore-v1'])
    expect(rows[0]).toMatchObject({
      current: true,
      ready: false,
      statusLabel: '待构建',
      documentCount: 30,
      createdAt: '2026-11-05T00:00:00.000Z'
    })
    expect(rows[1]).toMatchObject({ current: false, ready: true, statusLabel: '就绪' })
  })

  it('空索引版本列表返回空数组', () => {
    expect(indexVersionRows([])).toEqual([])
  })
})

describe('EVAL-DATA-003 页头副标题由真实数据派生', () => {
  const versions = [
    {
      id: 'iv-1',
      label: 'kore-v1',
      createdAt: '2026-11-02T00:00:00.000Z',
      documentCount: 30,
      chunkCount: 30,
      status: 'ready' as const,
      manifest: null
    }
  ]

  it('文档库副标题给出真实篇数、分块数与当前索引', () => {
    expect(knowledgeSubtitle(docs, versions)).toBe('2 篇 · 12 chunks · 索引 kore-v1')
  })

  it('索引版本副标题给出当前索引、文档数与分块数', () => {
    expect(indexSubtitle(docs, versions)).toBe('当前 kore-v1 · 2 篇文档 · 12 chunks')
  })

  it('无索引版本时不伪造版本名，显示 —', () => {
    expect(knowledgeSubtitle(docs, [])).toBe('2 篇 · 12 chunks · 索引 —')
    expect(indexSubtitle(docs, [])).toBe('当前 — · 2 篇文档 · 12 chunks')
  })
})
