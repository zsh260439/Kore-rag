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
  pending: '待切分',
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
  pending: 'idle',
  failed: 'err',
  dirty: 'idle',
  inactive: 'idle',
  deleted: 'idle',
}

export function statusTone(status: string): StatusTone {
  return TONE_BY_STATUS[status] ?? 'idle'
}

/** 文档详情状态文案：v4 demo 用「就绪 / 待构建」，与列表页「已索引 / 待索引」口径不同，集中在此避免两处漂移。 */
const DOC_DETAIL_STATUS_LABELS: Record<string, string> = {
  indexed: '就绪',
  processing: '处理中',
  pending: '待切分',
  failed: '失败',
  dirty: '待构建',
}

export function docDetailStatusLabel(status: string): string {
  if (!status) return '—'
  return DOC_DETAIL_STATUS_LABELS[status] ?? status
}

/** 时间展示：空值 / 非法时间兜底「—」。 */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const time = new Date(value)
  if (Number.isNaN(time.getTime())) return '—'
  return time.toLocaleString('zh-CN', { hour12: false })
}

/** 紧凑时间：索引活动行使用 MM-DD HH:mm，空值/非法时间兜底「—」。 */
export function formatShortDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const time = new Date(value)
  if (Number.isNaN(time.getTime())) return '—'
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${pad(time.getMonth() + 1)}-${pad(time.getDate())} ${pad(time.getHours())}:${pad(time.getMinutes())}`
}

/** 文档更新列：对齐 Demo 的 MM-DD 紧凑日期，空值/非法时间兜底「—」。 */
export function formatDocDate(value: string | null | undefined): string {
  if (!value) return '—'
  const time = new Date(value)
  if (Number.isNaN(time.getTime())) return '—'
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${pad(time.getMonth() + 1)}-${pad(time.getDate())}`
}

/** 文件大小：B / KB / MB；无真实来源显示「—」。 */
export function formatFileSize(bytes: number | null): string {
  if (bytes === null) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export interface KbRowModel {
  id: string
  name: string
  description: string | null
  status: string
  updatedLabel: string
  documentCount: number | null
  chunkCount: number | null
  averageChunks: number | null
  readyPercent: number | null
  readyCount: number | null
  processingCount: number | null
  failedCount: number | null
}

/** KB 列表行：透传真实字段；可选注入单库统计，缺失时保持 null 由 UI 显示「—」。 */
export function toKbRows(
  list: KnowledgeBaseSummary[],
  statsById: Partial<Record<string, KnowledgeBaseStats | null>> = {},
): KbRowModel[] {
  return list.map((item) => {
    const stats = statsById[item.id] ?? null
    const documentCount = stats?.documentCount ?? null
    const chunkCount = stats?.chunkCount ?? null
    const readyCount = stats?.documents.indexed ?? null
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      status: item.status,
      updatedLabel: formatDateTime(item.updatedAt),
      documentCount,
      chunkCount,
      averageChunks: stats?.averageChunks ?? null,
      readyPercent: stats?.readyPercent ?? null,
      readyCount,
      processingCount: stats?.documents.processing ?? null,
      failedCount: stats?.documents.failed ?? null,
    }
  })
}

export interface IndexActivityModel {
  id: string
  kbName: string
  label: string
  chunkCount: number
  statusLabel: string
  tone: StatusTone
  createdAt: string
  timeLabel: string
}

const INDEX_STATUS_LABELS: Record<string, string> = {
  ready: '已索引',
  dirty: '待索引',
  failed: '失败',
}

/** 索引活动：按各 KB 的真实 indexVersions 聚合，按创建时间倒序；无版本时返回空数组。 */
export function toIndexActivities(
  list: KnowledgeBaseSummary[],
  statsById: Partial<Record<string, KnowledgeBaseStats | null>>,
): IndexActivityModel[] {
  return list
    .flatMap((kb) =>
      (statsById[kb.id]?.indexVersions ?? []).map((version) => ({
        id: version.id,
        kbName: kb.name,
        label: version.label,
        chunkCount: version.chunkCount,
        statusLabel: INDEX_STATUS_LABELS[version.status],
        tone: statusTone(version.status),
        createdAt: version.createdAt,
        timeLabel: formatShortDateTime(version.createdAt),
      })),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

export interface DocRowModel {
  id: string
  name: string
  ext: string
  status: string
  statusLabel: string
  chunkCount: number
  /** 当前 manifest 下的字符数合计；null 由 UI 显示「—」。 */
  charCount: number | null
  /** 来源类型文案；null 显示「—」。 */
  sourceLabel: string
  dateLabel: string
  updatedLabel: string
}

/**
 * 来源类型中文映射。未知取值原样透传，便于后端新增来源时前端不用同步改也能显示。
 * 未收录不等于「本地」——不猜。
 */
const SOURCE_LABELS: Record<string, string> = {
  text: '文本',
  eval: '评测集',
  'pdf-copyable': 'PDF（可复制）',
  'pdf-ocr': 'PDF（OCR）',
  'pdf-complex': 'PDF（复杂版式）',
}

export function sourceLabel(kind: string | null): string {
  if (!kind) return '—'
  return SOURCE_LABELS[kind] ?? kind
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
    charCount: doc.charCount,
    sourceLabel: sourceLabel(doc.sourceKind),
    dateLabel: formatDocDate(doc.updatedAt),
    updatedLabel: formatDateTime(doc.updatedAt),
  }))
}

/** 文档状态页签键：全部 / 就绪 / 处理中 / 失败。 */
export type DocTabKey = 'all' | 'ready' | 'processing' | 'failed'

export interface DocTabModel {
  key: DocTabKey
  label: string
  count: number | null
}

/** 文档页签计数：全部取文档总数，其余按真实状态分桶。 */
export function toDocTabs(stats: KnowledgeBaseStats | null): DocTabModel[] {
  const buckets = stats?.documents
  return [
    { key: 'all', label: '全部', count: stats?.documentCount ?? null },
    { key: 'ready', label: '就绪', count: buckets?.indexed ?? null },
    { key: 'processing', label: '处理中', count: buckets?.processing ?? null },
    { key: 'failed', label: '失败', count: buckets?.failed ?? null },
  ]
}

/** 页签过滤：就绪桶只匹配服务端真实状态 indexed，其余按状态精确匹配；全部不过滤。 */
export function matchesTab(doc: Pick<DocRowModel, 'status'>, tab: DocTabKey): boolean {
  if (tab === 'all') return true
  if (tab === 'ready') return doc.status === 'indexed'
  if (tab === 'processing') return doc.status === 'processing' || doc.status === 'pending'
  return doc.status === tab
}

/** 构建结果提示：用服务端回读的真实计数描述本次构建，status 非 ready 不写成成功。 */
export function indexBuildNotice(result: {
  label: string
  documentCount: number
  chunkCount: number
  status: string
  failedDocuments?: Array<{ name: string; attempts: number }>
}): string {
  const counts = `${result.documentCount} 个文档 / ${result.chunkCount} 个分块`
  if (result.status === 'failed') return `索引 ${result.label} 构建未完成：${counts}`
  const failed = result.failedDocuments ?? []
  if (failed.length === 0) return `索引 ${result.label} 已构建：${counts}`
  const names = failed.map((item) => `${item.name}（重试 ${item.attempts} 次）`).join('、')
  return `索引 ${result.label} 部分完成：${counts}；${failed.length} 篇解析失败已沿用旧片段：${names}`
}

/** 写操作失败提示：INDEX_BUILD_PENDING 说明构建未开放，其余保留服务端原因。 */
export function writeFailureNotice(error: { code: string; message: string }): string {
  if (error.code === 'INDEX_BUILD_PENDING') return `索引构建未开放：${error.message}`
  return `操作失败：${error.message}`
}
