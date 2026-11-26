import type { RunSummary } from '@kore/share-type'

/** 状态语气分桶：SFC 据此映射官方 Badge variant，纯逻辑不依赖 UI 组件。 */
export type StatusTone = 'running' | 'success' | 'danger' | 'neutral'

/** 列表行展示模型：派生文案与兜底占位，原始字段不伪造。 */
export interface TraceRow {
  runId: string
  conversationId: string
  query: string
  modeLabel: string
  think: boolean
  status: string | null
  statusLabel: string
  statusTone: StatusTone
  model: string
  startedAt: string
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

const PLACEHOLDER = '—'

const STATUS_LABELS: Record<string, string> = {
  run: '运行中',
  ok: '完成',
  err: '失败',
  stopped: '已停止',
}

/** 开始时间展示：空值 / 非法时间兜底「—」，合法时间走本地化格式。 */
export function formatStartedAt(startedAt: string | null): string {
  if (startedAt === null || startedAt.trim() === '') return PLACEHOLDER
  const time = new Date(startedAt)
  if (Number.isNaN(time.getTime())) return PLACEHOLDER
  return time.toLocaleString('zh-CN', { hour12: false })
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
  return {
    runId: summary.runId,
    conversationId: summary.conversationId,
    query: query === '' ? PLACEHOLDER : query,
    modeLabel: modeLabelOf(summary.mode),
    think: summary.think,
    status: summary.status,
    statusLabel: statusLabelOf(summary.status),
    statusTone: statusToneOf(summary.status),
    model: model === '' ? PLACEHOLDER : model,
    startedAt: formatStartedAt(summary.startedAt),
  }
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
