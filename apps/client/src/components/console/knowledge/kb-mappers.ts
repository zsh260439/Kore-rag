import type {
  ConsoleStats,
  KnowledgeBaseStats,
  KnowledgeBaseSummary,
  KnowledgeDocumentSummary,
} from '@kore/share-type'

/** 统计卡展示模型：value 为 null 时 UI 显示「—」，不伪造计数。 */
export interface StatCardModel {
  key: string
  label: string
  unit: string
  value: number | null
}

type OverviewStats = Pick<
  ConsoleStats,
  'knowledgeBaseCount' | 'documentCount' | 'chunkCount' | 'indexVersionCount'
>

/** 概览看板四张统计卡：知识库 / 文档 / 片段 / 索引版本。 */
export function toOverviewCards(stats: OverviewStats | null): StatCardModel[] {
  return [
    { key: 'kb', label: '知识库', unit: '个', value: stats?.knowledgeBaseCount ?? null },
    { key: 'doc', label: '文档', unit: '个', value: stats?.documentCount ?? null },
    { key: 'chunk', label: '片段', unit: '块', value: stats?.chunkCount ?? null },
    { key: 'index', label: '索引版本', unit: '个', value: stats?.indexVersionCount ?? null },
  ]
}

/** 计数展示：空值兜底「—」，有限数字走千分位。 */
export function formatCount(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : value.toLocaleString('zh-CN')
}

const STATUS_LABELS: Record<string, string> = {
  active: '启用',
  inactive: '停用',
  ready: '就绪',
  indexed: '已索引',
  processing: '处理中',
  dirty: '待索引',
  failed: '失败',
  deleted: '已删除',
}

/** 状态文案派生：已知状态映射中文，未知原样透传，空值兜底「—」。 */
export function statusLabel(status: string): string {
  if (!status) return '—'
  return STATUS_LABELS[status] ?? status
}

/** 状态色调：对应基准 badge 的 ok / prog / err / idle 四档。 */
export type StatusTone = 'ok' | 'prog' | 'err' | 'idle'

const TONE_BY_STATUS: Record<string, StatusTone> = {
  active: 'ok',
  ready: 'ok',
  indexed: 'ok',
  processing: 'prog',
  failed: 'err',
  dirty: 'idle',
  inactive: 'idle',
  deleted: 'idle',
}

export function statusTone(status: string): StatusTone {
  return TONE_BY_STATUS[status] ?? 'idle'
}

/** 时间展示：空值 / 非法时间兜底「—」。 */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const time = new Date(value)
  if (Number.isNaN(time.getTime())) return '—'
  return time.toLocaleString('zh-CN', { hour12: false })
}

/** 聚合统计更新时间：无来源时间戳时诚实标注暂不可用。 */
export function formatGeneratedAt(iso: string | null | undefined): string {
  if (!iso) return '统计暂不可用'
  const text = formatDateTime(iso)
  return text === '—' ? '统计暂不可用' : `更新于 ${text}`
}

export interface KbRowModel {
  id: string
  name: string
  status: string
  statusLabel: string
  createdAt: string
  updatedAt: string
  updatedLabel: string
}

/** KB 列表行：透传真实字段，派生状态文案与更新时间。 */
export function toKbRows(list: KnowledgeBaseSummary[]): KbRowModel[] {
  return list.map((item) => ({
    id: item.id,
    name: item.name,
    status: item.status,
    statusLabel: statusLabel(item.status),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    updatedLabel: formatDateTime(item.updatedAt),
  }))
}

export interface DocRowModel {
  id: string
  name: string
  ext: string
  status: string
  statusLabel: string
  chunkCount: number
  updatedLabel: string
}

/** 文档列表行：透传真实字段；ext 为 null 时兜底「—」，不编造后缀。 */
export function toDocRows(documents: KnowledgeDocumentSummary[]): DocRowModel[] {
  return documents.map((doc) => ({
    id: doc.id,
    name: doc.name,
    ext: doc.ext ?? '—',
    status: doc.status,
    statusLabel: statusLabel(doc.status),
    chunkCount: doc.chunkCount,
    updatedLabel: formatDateTime(doc.updatedAt),
  }))
}

/** 文档状态页签键：全部 / 就绪 / 处理中 / 失败。 */
export type DocTabKey = 'all' | 'ready' | 'processing' | 'failed'

export interface DocTabModel {
  key: DocTabKey
  label: string
  count: number
}

/** 文档页签计数：全部取文档总数，其余按真实状态分桶。 */
export function toDocTabs(stats: KnowledgeBaseStats | null): DocTabModel[] {
  const buckets = stats?.documents
  return [
    { key: 'all', label: '全部', count: stats?.documentCount ?? 0 },
    { key: 'ready', label: '就绪', count: buckets?.indexed ?? 0 },
    { key: 'processing', label: '处理中', count: buckets?.processing ?? 0 },
    { key: 'failed', label: '失败', count: buckets?.failed ?? 0 },
  ]
}

/** 页签过滤：就绪桶覆盖 indexed / ready，其余按状态精确匹配；全部不过滤。 */
export function matchesTab(doc: Pick<DocRowModel, 'status'>, tab: DocTabKey): boolean {
  if (tab === 'all') return true
  if (tab === 'ready') return doc.status === 'indexed' || doc.status === 'ready'
  return doc.status === tab
}
