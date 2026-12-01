import { describe, expect, it } from 'vitest'
import type {
  ConsoleStats,
  KnowledgeBaseStats,
  KnowledgeBaseSummary,
  KnowledgeDocumentSummary,
} from '@kore/share-type'
import {
  formatCount,
  formatDocDate,
  formatDateTime,
  formatFileSize,
  docDetailStatusLabel,
  formatShortDateTime,
  indexBuildNotice,
  matchesTab,
  sourceLabel,
  statusLabel,
  statusTone,
  toDocRows,
  toDocTabs,
  toIndexActivities,
  toKbRows,
  toOverviewCards,
  writeFailureNotice,
  type DocTabKey,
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
  averageChunks: 7.3,
  readyPercent: 100,
  chunkSize: null,
  currentIndexVersionId: null,
}

describe('KBCONSOLE-001 概览统计卡映射', () => {
  it('stats 为 null 时四张卡数值全部为 null（UI 显示「—」，不伪造数据）', () => {
    expect(toOverviewCards(null)).toEqual([
      { key: 'kb', label: '知识库', unit: '个', value: null },
      { key: 'doc', label: '文档', unit: '个', value: null },
      { key: 'chunk', label: '片段', unit: '块', value: null },
      { key: 'index', label: '索引版本', unit: '个', value: null },
    ])
  })

  it('stats 存在时按真实计数映射四张卡并带单位', () => {
    expect(toOverviewCards(overviewStats)).toEqual([
      { key: 'kb', label: '知识库', unit: '个', value: 1 },
      { key: 'doc', label: '文档', unit: '个', value: 30 },
      { key: 'chunk', label: '片段', unit: '块', value: 30 },
      { key: 'index', label: '索引版本', unit: '个', value: 1 },
    ])
  })
})

describe('KBCONSOLE-002 状态色调派生', () => {
  it('就绪 / 处理中 / 失败分别映射 ok / prog / err，其余落 idle', () => {
    expect(statusTone('indexed')).toBe('ok')
    expect(statusTone('ready')).toBe('ok')
    expect(statusTone('active')).toBe('ok')
    expect(statusTone('processing')).toBe('prog')
    expect(statusTone('failed')).toBe('err')
    expect(statusTone('dirty')).toBe('idle')
    expect(statusTone('inactive')).toBe('idle')
    expect(statusTone('deleted')).toBe('idle')
    expect(statusTone('')).toBe('idle')
    expect(statusTone('weird')).toBe('idle')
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
    expect(formatDateTime('2026-11-26T10:00:00.000Z')).toMatch(
      /^\d{4}\/\d{1,2}\/\d{1,2} \d{2}:\d{2}:\d{2}$/,
    )
  })

  it('formatShortDateTime：输出 MM-DD HH:mm，空值与非法时间显示「—」', () => {
    expect(formatShortDateTime(null)).toBe('—')
    expect(formatShortDateTime('not-a-date')).toBe('—')
    expect(formatShortDateTime('2026-11-26T10:00:00.000Z')).toMatch(/^11-26 \d{2}:\d{2}$/)
  })

  it('formatFileSize：null 显示「—」，B/KB/MB 边界正确', () => {
    expect(formatFileSize(null)).toBe('—')
    expect(formatFileSize(0)).toBe('0 B')
    expect(formatFileSize(1023)).toBe('1023 B')
    expect(formatFileSize(1024)).toBe('1.0 KB')
    expect(formatFileSize(245235)).toBe('239.5 KB')
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB')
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

  it('docDetailStatusLabel：详情页按 v4 用「就绪 / 待构建」，未知原样透传', () => {
    expect(docDetailStatusLabel('indexed')).toBe('就绪')
    expect(docDetailStatusLabel('processing')).toBe('处理中')
    expect(docDetailStatusLabel('failed')).toBe('失败')
    expect(docDetailStatusLabel('dirty')).toBe('待构建')
    expect(docDetailStatusLabel('weird')).toBe('weird')
    // 与 statusLabel 保持同一空值契约：空串不渲染成空白徽标
    expect(docDetailStatusLabel('')).toBe('—')
  })
})

const kbSummary: KnowledgeBaseSummary = {
  id: 'kb-1',
  name: '示例知识库',
  description: '冷链与仓储规范',
  status: 'active',
  currentIndexVersionId: 'iv-1',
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
    expect(row.description).toBe('冷链与仓储规范')
    expect(row.status).toBe('active')
    expect(row.updatedLabel).not.toBe('—')
    expect(row.documentCount).toBeNull()
    expect(row.averageChunks).toBeNull()
    expect(row.readyPercent).toBeNull()
  })

  it('注入单库统计后只补真实文档 / 分块，不生成前端指标', () => {
    const [row] = toKbRows([kbSummary], { 'kb-1': detailStats })
    expect(row.documentCount).toBe(12)
    expect(row.chunkCount).toBe(88)
    expect(row.readyCount).toBe(12)
    // 直接透传后端值（7.3 / 100），而不是用 88/12 在本地重算。
    expect(row.averageChunks).toBe(7.3)
    expect(row.readyPercent).toBe(100)
  })
})

const docSummary: KnowledgeDocumentSummary = {
  id: 'doc-1',
  knowledgeBaseId: 'kb-1',
  name: '使用手册.pdf',
  ext: 'pdf',
  status: 'indexed',
  chunkCount: 12,
  charCount: 3200,
  sourceKind: 'pdf-copyable',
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

  it('字数与来源读真实字段：字数原样透传，来源映射成中文', () => {
    const [row] = toDocRows([docSummary])
    expect(row.charCount).toBe(3200)
    expect(row.sourceLabel).toBe('PDF（可复制）')
  })

  it('无片段文档的字数与来源都显示「—」，不显示 0', () => {
    const [row] = toDocRows([{ ...docSummary, chunkCount: 0, charCount: null, sourceKind: null }])
    expect(row.charCount).toBeNull()
    expect(row.sourceLabel).toBe('—')
  })

  it('来源映射覆盖已知取值，未知取值原样透传而不猜成「本地」', () => {
    expect(sourceLabel('text')).toBe('文本')
    expect(sourceLabel('eval')).toBe('评测集')
    expect(sourceLabel('pdf-ocr')).toBe('PDF（OCR）')
    expect(sourceLabel('pdf-complex')).toBe('PDF（复杂版式）')
    expect(sourceLabel('something-new')).toBe('something-new')
  })

  it('文档无扩展名时 ext 显示「—」，不编造后缀', () => {
    const [row] = toDocRows([{ ...docSummary, ext: null }])
    expect(row.ext).toBe('—')
  })

  it('更新列用 MM-DD 紧凑格式，避免长日期挤成两行', () => {
    expect(formatDocDate('2026-11-24T01:48:36.000Z')).toBe('11-24')
    expect(formatDocDate(null)).toBe('—')
    expect(formatDocDate('not-a-date')).toBe('—')
  })
})

describe('KBCONSOLE-007 文档状态页签计数', () => {
  it('stats 为 null 时四个页签计数为 null（UI 显示「—」，不补 0）', () => {
    expect(toDocTabs(null)).toEqual([
      { key: 'all', label: '全部', count: null },
      { key: 'ready', label: '就绪', count: null },
      { key: 'processing', label: '处理中', count: null },
      { key: 'failed', label: '失败', count: null },
    ])
  })

  it('按真实状态分桶计数：全部取文档总数，其余取对应桶', () => {
    expect(toDocTabs(detailStats)).toEqual([
      { key: 'all', label: '全部', count: 12 },
      { key: 'ready', label: '就绪', count: 12 },
      { key: 'processing', label: '处理中', count: 0 },
      { key: 'failed', label: '失败', count: 0 },
    ])
  })
})

describe('KBCONSOLE-008 页签过滤判定', () => {
  const cases: Array<[string, DocTabKey, boolean]> = [
    ['indexed', 'ready', true],
    ['ready', 'ready', false],
    ['processing', 'processing', true],
    ['pending', 'processing', true],
    ['failed', 'failed', true],
    ['dirty', 'all', true],
    ['indexed', 'processing', false],
    ['failed', 'ready', false],
  ]

  it.each(cases)('状态 %s 在页签 %s 下匹配=%s', (status, tab, expected) => {
    expect(matchesTab({ ...docSummary, status }, tab)).toBe(expected)
  })

  it('全部页签不过滤任何状态', () => {
    expect(matchesTab({ ...docSummary, status: 'dirty' }, 'all')).toBe(true)
  })
})

describe('KBCONSOLE-009 索引活动聚合', () => {
  const versionStats: KnowledgeBaseStats = {
    ...detailStats,
    indexVersions: [
      {
        id: 'iv-1',
        label: 'kore-v1',
        createdAt: '2026-11-26T10:00:00.000Z',
        documentCount: 12,
        chunkCount: 88,
        status: 'ready',
        manifest: null,
      },
      {
        id: 'iv-0',
        label: 'kore-v0',
        createdAt: '2026-11-25T10:00:00.000Z',
        documentCount: 10,
        chunkCount: 70,
        status: 'dirty',
        manifest: null,
      },
    ],
  }

  it('按真实 indexVersions 聚合，按创建时间倒序', () => {
    const rows = toIndexActivities([kbSummary], { 'kb-1': versionStats })
    expect(rows.map((row) => row.id)).toEqual(['iv-1', 'iv-0'])
    expect(rows[0]).toMatchObject({
      kbName: '示例知识库',
      label: 'kore-v1',
      chunkCount: 88,
      statusLabel: '已索引',
      tone: 'ok',
    })
    expect(rows[1].statusLabel).toBe('待索引')
  })

  it('没有统计或没有索引版本时返回空数组', () => {
    expect(toIndexActivities([kbSummary], {})).toEqual([])
    expect(toIndexActivities([kbSummary], { 'kb-1': { ...detailStats, indexVersions: [] } })).toEqual([])
  })
})

describe('KBCONSOLE-010 写操作反馈文案', () => {
  it('构建成功按真实计数回读文案，不夸大为全库完成', () => {
    expect(indexBuildNotice({ label: 'kore-v1', documentCount: 30, chunkCount: 30, status: 'ready' })).toBe(
      '索引 kore-v1 已构建：30 个文档 / 30 个分块',
    )
  })

  it('构建状态 failed 时如实提示失败，不返回成功文案', () => {
    expect(indexBuildNotice({ label: 'kore-v1', documentCount: 3, chunkCount: 0, status: 'failed' })).toBe(
      '索引 kore-v1 构建未完成：3 个文档 / 0 个分块',
    )
  })

  it('INDEX_BUILD_PENDING 提示原样透出，并说明未提交', () => {
    expect(
      writeFailureNotice({ code: 'INDEX_BUILD_PENDING', message: '该 KB 尚无索引版本' }),
    ).toBe('索引构建未开放：该 KB 尚无索引版本')
  })

  it('其他失败保留服务端 message，不吞掉原因', () => {
    expect(writeFailureNotice({ code: 'NOT_FOUND', message: '知识库或文档不存在' })).toBe(
      '操作失败：知识库或文档不存在',
    )
  })
})
