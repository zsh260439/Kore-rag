import type { ExecutionMode, RunSummary } from '@kore/share-type'

export type StatusTone = 'running' | 'success' | 'danger' | 'neutral'

/** 列表行展示模型：派生文案与兜底占位，原始字段不伪造。 */
export interface TraceRow {
  runId: string
  conversationId: string
  query: string
  /** 列表主标题：真实问题；同题多 run 用第二行完整 runId 区分。 */
  title: string
  modeLabel: string
  mode: ExecutionMode
  think: boolean
  status: string | null
  statusLabel: string
  statusTone: StatusTone
  model: string
  startedAt: string
  /** 列表右侧时间：只保留 MM-DD HH:mm，完整时间在详情头。 */
  timeLabel: string
  /** 可检索的聚合文本：问题、runId、会话、模型、状态中文标签。 */
  searchText: string
}

/** 详情入参形状：与 fetchRunDetail 返回结构对齐，纯逻辑不引用 api 层。 */
export interface TraceDetailInput {
  status: string | null
  payload: Record<string, unknown> | null
}

/** 详情展示模型：hasData 为 false 时 SFC 渲染诚实空态。 */
export interface TraceDetail {
  runId: string
  status: string | null
  statusLabel: string
  statusTone: StatusTone
  payloadText: string
  hasData: boolean
}

export const PLACEHOLDER = '—'

const STATUS_LABELS: Record<string, string> = {
  run: '运行中',
  ok: '完成',
  err: '失败',
  stopped: '已停止',
}

export const STOP_LABELS: Record<string, string> = {
  sufficient_evidence: '证据充分',
  max_attempts: '达到上限',
  no_tool_call: '未调用工具',
  duplicate_action: '重复动作',
  no_search_hits: '无命中',
  unresolved_conflict: '冲突未决',
  cancelled: '已取消',
  error: '错误',
}

/** 开始时间展示：空值 / 非法时间兜底「—」，合法时间走本地化格式。 */
export function formatStartedAt(startedAt: string | null): string {
  if (startedAt === null || startedAt.trim() === '') return PLACEHOLDER
  const time = new Date(startedAt)
  if (Number.isNaN(time.getTime())) return PLACEHOLDER
  return time.toLocaleString('zh-CN', { hour12: false })
}

/** 列表时间：同一天只显示 HH:mm，跨天带 MM-DD，避免窄栏被年份挤掉。 */
export function shortStartedAt(startedAt: string | null): string {
  if (startedAt === null || startedAt.trim() === '') return PLACEHOLDER
  const time = new Date(startedAt)
  if (Number.isNaN(time.getTime())) return PLACEHOLDER
  const now = new Date()
  const sameDay =
    time.getFullYear() === now.getFullYear() &&
    time.getMonth() === now.getMonth() &&
    time.getDate() === now.getDate()
  return time.toLocaleString('zh-CN', {
    hour12: false,
    ...(sameDay ? {} : { month: '2-digit', day: '2-digit' }),
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** 状态文案：已知状态映射中文，未知原样透传，空值兜底「—」。 */
export function statusLabelOf(status: string | null): string {
  if (status === null || status.trim() === '') return PLACEHOLDER
  return STATUS_LABELS[status] ?? status
}

/** 状态语气：run/ok/err 分桶，stopped 与未知状态归入 neutral。 */
export function statusToneOf(status: string | null): StatusTone {
  if (status === 'run') return 'running'
  if (status === 'ok') return 'success'
  if (status === 'err') return 'danger'
  return 'neutral'
}

/** 模式文案：rag / agentic 映射标签，其余兜底「—」。 */
export function modeLabelOf(mode: string | null): string {
  if (mode === 'rag') return 'RAG'
  if (mode === 'agentic') return 'Agentic'
  return PLACEHOLDER
}

/** payload 序列化：null 返回空串（不渲染空代码块），对象按两空格缩进输出。 */
export function formatPayload(payload: Record<string, unknown> | null): string {
  if (payload === null) return ''
  return JSON.stringify(payload, null, 2)
}

/** 列表行映射：query / model 空值兜底「—」，时间与状态走派生函数。 */
export function summarizeRow(summary: RunSummary): TraceRow {
  const query = summary.query.trim()
  const model = summary.model?.trim() ?? ''
  const queryText = query === '' ? PLACEHOLDER : query
  const statusLabel = statusLabelOf(summary.status)
  const modeLabel = modeLabelOf(summary.mode)
  const row: TraceRow = {
    runId: summary.runId,
    conversationId: summary.conversationId,
    query: queryText,
    title: queryText,
    modeLabel,
    mode: summary.mode,
    think: summary.think,
    status: summary.status,
    statusLabel,
    statusTone: statusToneOf(summary.status),
    model: model === '' ? PLACEHOLDER : model,
    startedAt: formatStartedAt(summary.startedAt),
    timeLabel: shortStartedAt(summary.startedAt),
    searchText: '',
  }
  row.searchText = [
    row.title,
    row.runId,
    row.conversationId,
    row.model,
    row.statusLabel,
    row.modeLabel,
  ].join(' ').toLowerCase()
  return row
}

/** 详情映射：status 或 payload 任一非空即视为有数据，二者皆空走空态。 */
export function summarizeDetail(runId: string, detail: TraceDetailInput): TraceDetail {
  return {
    runId,
    status: detail.status,
    statusLabel: statusLabelOf(detail.status),
    statusTone: statusToneOf(detail.status),
    payloadText: formatPayload(detail.payload),
    hasData: detail.status !== null || detail.payload !== null,
  }
}

/* payload 读取工具：只在入口把 unknown 收窄一次，其余模块复用。 */
export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

export function nf(value: number | null): string {
  return value === null ? PLACEHOLDER : value.toLocaleString('zh-CN')
}

export function msText(ms: number | null): string {
  return ms === null ? PLACEHOLDER : `${ms}ms`
}
