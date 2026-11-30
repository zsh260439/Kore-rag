import type { ExecutionMode, RunSummary } from '@kore/share-type'

/** 列表行展示模型：派生文案与兜底占位，原始字段不伪造。 */
export interface TraceRow {
  runId: string
  conversationId: string
  query: string
  /** 列表主标题：真实问题；无问题文本退回 runId，同题多 run 用第二行完整 runId 区分。 */
  title: string
  modeLabel: string
  mode: ExecutionMode
  think: boolean
  status: string | null
  model: string
  /** 列表右侧时间：只保留 MM-DD HH:mm，完整时间在详情头。 */
  timeLabel: string
  /** 排序用时间戳；null 表示无真实开始时间，展示仍用 timeLabel。 */
  startedAtMs: number | null
  /** 可检索的聚合文本：问题、runId、会话、模型、状态中文标签。 */
  searchText: string
}

export const PLACEHOLDER = '—'

const STATUS_LABELS: Record<string, string> = {
  run: '运行中',
  ok: '完成',
  err: '失败',
  stopped: '已停止',
}

interface StatusStyle {
  dot: string
  chipLabel: string
  chipClass: string
}

/** 状态 → 圆点 / 检查器 chip 的唯一映射，页面不再各写一套 switch。 */
const STATUS_STYLES: Record<string, StatusStyle> = {
  ok: { dot: 'bg-ok', chipLabel: 'ok', chipClass: 'bg-okbg text-ok' },
  degraded: { dot: 'bg-warn', chipLabel: '降级', chipClass: 'bg-warnbg text-warn' },
  err: { dot: 'bg-err', chipLabel: 'error', chipClass: 'bg-errbg text-err' },
  error: { dot: 'bg-err', chipLabel: 'error', chipClass: 'bg-errbg text-err' },
  run: { dot: 'bg-accent animate-[dotp_1.4s_infinite]', chipLabel: 'running', chipClass: 'bg-warnbg text-warn' },
  running: { dot: 'bg-accent animate-[dotp_1.4s_infinite]', chipLabel: 'running', chipClass: 'bg-warnbg text-warn' },
  stopped: { dot: 'bg-warn', chipLabel: PLACEHOLDER, chipClass: 'bg-tag text-ink4' },
  skipped: { dot: 'bg-idle', chipLabel: 'skipped', chipClass: 'bg-tag text-ink4' },
}

const IDLE_STYLE: StatusStyle = { dot: 'bg-idle', chipLabel: PLACEHOLDER, chipClass: 'bg-tag text-ink4' }

export function statusStyleOf(status: string | null): StatusStyle {
  return status === null ? IDLE_STYLE : STATUS_STYLES[status] ?? IDLE_STYLE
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

/** 列表行映射：query / model 空值兜底「—」，标题与时间走派生函数。 */
export function summarizeRow(summary: RunSummary): TraceRow {
  const query = summary.query.trim()
  const model = summary.model?.trim() ?? ''
  const queryText = query === '' ? PLACEHOLDER : query
  const started = summary.startedAt === null ? Number.NaN : Date.parse(summary.startedAt)
  const modeLabel = modeLabelOf(summary.mode)
  const row: TraceRow = {
    runId: summary.runId,
    conversationId: summary.conversationId,
    query: queryText,
    title: queryText === PLACEHOLDER ? summary.runId : queryText,
    modeLabel,
    mode: summary.mode,
    think: summary.think,
    status: summary.status,
    model: model === '' ? PLACEHOLDER : model,
    timeLabel: shortStartedAt(summary.startedAt),
    startedAtMs: Number.isNaN(started) ? null : started,
    searchText: '',
  }
  row.searchText = [
    row.title,
    row.runId,
    row.conversationId,
    row.model,
    statusLabelOf(summary.status),
    row.modeLabel,
  ].join(' ').toLowerCase()
  return row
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

export interface HighlightSegment {
  text: string
  hit: boolean
}

/**
 * 证据高亮：只按调用方传入的确定性字段做字面量切分，不做同义词、分词或模糊推断。
 * 空白关键词丢弃，避免把整段正文切成空片段。
 */
export function highlightSegments(text: string, keywords: string[]): HighlightSegment[] {
  const terms = keywords.map((item) => item.trim()).filter((item) => item !== '')
  if (text === '' || terms.length === 0) return [{ text, hit: false }]

  const pattern = terms
    .sort((left, right) => right.length - left.length)
    .map((item) => item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')
  const segments: HighlightSegment[] = []
  let cursor = 0
  for (const match of text.matchAll(new RegExp(pattern, 'g'))) {
    const index = match.index ?? 0
    if (index > cursor) segments.push({ text: text.slice(cursor, index), hit: false })
    segments.push({ text: match[0], hit: true })
    cursor = index + match[0].length
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), hit: false })
  return segments
}

/**
 * 证据高亮词：只取本条命中真实带出的定位字段与正文里可正则判定的数字事实（阈值 / 时限 / 比例），
 * 与基准页高亮 650、500、4 小时、50% 的做法一致；不做同义词扩展。
 */
export function evidenceHighlightTerms(text: string, fields: Array<string | null>): string[] {
  const unit = '(?:小时|分钟|天|个月|年|%|毫米|厘米|兆帕|伏|摄氏度|℃|次|条|篇|处)'
  // 日期先摘掉，避免 2026-09-08 / 2026 年 9 月 8 日 被拆成三个噪声高亮。
  const withoutDates = text.replace(/\d{4}\s*[-/年]\s*\d{1,2}\s*[-/月]\s*\d{1,2}\s*日?/g, ' ')
  const withUnit = withoutDates.match(new RegExp(`\\d+(?:\\.\\d+)?\\s*${unit}`, 'g')) ?? []
  // 裸数字只收三位以上：410 / 500 这类阈值有意义，序号 1、2 和版本号不标。
  const bare = (withoutDates.match(/\d+(?:\.\d+)?/g) ?? []).filter(
    (item) => !item.includes('.') && item.length >= 3,
  )
  return [...fields.filter((item): item is string => item !== null), ...withUnit, ...bare]
}
