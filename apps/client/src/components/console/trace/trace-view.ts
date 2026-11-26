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

const STOP_LABELS: Record<string, string> = {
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

/* -------------------------------------------------------------------------- */
/* 链路详情展示模型                                                            */
/* -------------------------------------------------------------------------- */

export type TraceFilterKey = 'all' | 'ok' | 'err' | 'run' | 'stopped'

export interface FilterOption {
  key: TraceFilterKey
  label: string
}

/** 左栏筛选 pills：顺序与基准一致。 */
export const TRACE_FILTERS: FilterOption[] = [
  { key: 'all', label: '全部' },
  { key: 'ok', label: '成功' },
  { key: 'err', label: '失败' },
  { key: 'run', label: '运行中' },
  { key: 'stopped', label: '已停止' },
]

/** 按状态分桶计数；all 为总数。 */
export function countByStatus(rows: TraceRow[]): Record<TraceFilterKey, number> {
  const counts: Record<TraceFilterKey, number> = { all: rows.length, ok: 0, err: 0, run: 0, stopped: 0 }
  for (const row of rows) {
    if (row.status === 'ok') counts.ok += 1
    else if (row.status === 'err') counts.err += 1
    else if (row.status === 'run') counts.run += 1
    else if (row.status === 'stopped') counts.stopped += 1
  }
  return counts
}

/** 列表筛选：状态桶 + runId/问题子串（忽略大小写）；无查询词只走状态。 */
export function filterRows(rows: TraceRow[], filter: TraceFilterKey, query: string): TraceRow[] {
  const q = query.trim().toLowerCase()
  return rows.filter((row) => {
    if (filter !== 'all' && row.status !== filter) return false
    if (!q) return true
    return row.runId.toLowerCase().includes(q) || row.query.toLowerCase().includes(q)
  })
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function nf(value: number | null): string {
  return value === null ? PLACEHOLDER : value.toLocaleString('zh-CN')
}

function msText(ms: number | null): string {
  return ms === null ? PLACEHOLDER : `${ms}ms`
}

export interface MetricModel {
  key: string
  label: string
  value: string
  sub: string
  ratio: number | null
}

export interface ShareSegment {
  ratio: number
  bad: boolean
  label: string
}

export interface TimelineSpanModel {
  key: string
  level: 0 | 1
  name: string
  service: string | null
  ms: number | null
  start: number | null
  status: string | null
  leftPct: number | null
  widthPct: number | null
  msLabel: string
  hi: boolean
}

export interface FunnelCellModel {
  key: string
  label: string
  value: string
  unit: string
  ratio: number | null
}

export interface HitScoreModel {
  label: string
  value: number | null
  pct: number | null
}

export interface HitRowModel {
  n: number
  doc: string
  page: number | null
  section: string | null
  kept: boolean
  drop: string | null
  scores: HitScoreModel[]
}

export interface KvRowModel {
  k: string
  v: string
  mono: boolean
}

export interface InspModel {
  name: string
  spanId: string
  status: string | null
  rows: KvRowModel[]
  params: KvRowModel[]
  input: KvRowModel[]
  output: KvRowModel[]
  error: { code: string; message: string } | null
  payloadText: string
}

export interface InspSlot {
  key: string
  level: 0 | 1
  name: string
  insp: InspModel
}

export interface TraceDetailModel {
  runId: string
  status: string | null
  statusLabel: string
  statusTone: StatusTone
  startedLabel: string
  user: string
  ws: string
  model: string
  stopLabel: string | null
  question: string
  rewritten: string | null
  metrics: MetricModel[]
  share: ShareSegment[]
  stages: TimelineSpanModel[]
  stageCount: number
  subCount: number
  funnel: FunnelCellModel[]
  hits: HitRowModel[]
  hitsEmpty: boolean
  hitsEmptyReason: string
  answer: string
  answerEmpty: boolean
  answerNote: string
  citedCount: number
  keptEvidence: number
  inspSlots: InspSlot[]
  payloadText: string
  hasData: boolean
  error: { code: string; message: string; stage: string | null } | null
}

function kvValue(value: unknown): string {
  if (value === null || value === undefined) return PLACEHOLDER
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}

function kvRows(obj: Record<string, unknown>): KvRowModel[] {
  return Object.entries(obj).map(([k, v]) => ({ k, v: kvValue(v), mono: true }))
}

function stageMs(stage: Record<string, unknown>): number {
  return asNumber(stage.ms) ?? 0
}

function buildInsp(span: Record<string, unknown>, runId: string, totalMs: number): InspModel {
  const ms = asNumber(span.ms)
  const start = asNumber(span.start)
  const ratio = totalMs > 0 && ms !== null ? (ms / totalMs) * 100 : null
  const err = asRecord(span.error)
  const params = asRecord(span.params) ?? {}
  const input = asRecord(span.input) ?? {}
  const output = asRecord(span.output) ?? {}
  const payloadInfo = {
    name: asString(span.name) ?? PLACEHOLDER,
    service: asString(span.service),
    ms,
    start,
    status: typeof span.status === 'string' ? span.status : null,
    params,
    input,
    output,
    error: err,
  }
  return {
    name: payloadInfo.name,
    spanId: asString(span.span) ?? runId,
    status: payloadInfo.status,
    rows: [
      { k: '开始', v: start !== null ? `+${start}ms` : PLACEHOLDER, mono: true },
      { k: '耗时', v: msText(ms), mono: true },
      { k: '占比', v: ratio !== null ? `${ratio.toFixed(1)}%` : PLACEHOLDER, mono: true },
      { k: 'service', v: asString(span.service) ?? PLACEHOLDER, mono: true },
    ],
    params: kvRows(params),
    input: kvRows(input),
    output: kvRows(output),
    error: err
      ? { code: asString(err.code) ?? PLACEHOLDER, message: asString(err.message) ?? PLACEHOLDER }
      : null,
    payloadText: JSON.stringify(payloadInfo, null, 2),
  }
}

function emptyDetail(runId: string, status: string | null): TraceDetailModel {
  return {
    runId,
    status,
    statusLabel: statusLabelOf(status),
    statusTone: statusToneOf(status),
    startedLabel: PLACEHOLDER,
    user: PLACEHOLDER,
    ws: PLACEHOLDER,
    model: PLACEHOLDER,
    stopLabel: null,
    question: '',
    rewritten: null,
    metrics: [],
    share: [],
    stages: [],
    stageCount: 0,
    subCount: 0,
    funnel: [],
    hits: [],
    hitsEmpty: true,
    hitsEmptyReason: '没有命中片段',
    answer: '',
    answerEmpty: true,
    answerNote: '等待检索',
    citedCount: 0,
    keptEvidence: 0,
    inspSlots: [],
    payloadText: '',
    hasData: false,
    error: null,
  }
}

/** 详情全量映射：从真实 payload 派生展示模型；缺字段一律兜底，不补造数值。 */
export function summarizeTraceDetail(runId: string, detail: TraceDetailInput): TraceDetailModel {
  const payload = detail.payload
  if (payload === null) return emptyDetail(runId, detail.status)

  const trace = asRecord(payload.trace) ?? {}
  const stagesRaw = asArray(payload.stages)
  const hitsRaw = asArray(payload.hits)
  const errorRecord = asRecord(payload.error)

  const totalMs = stagesRaw.reduce<number>((sum, raw) => sum + stageMs(asRecord(raw) ?? {}), 0)

  /* 时间线：顶层阶段 + 子步骤拍平，条形位置/宽度相对总耗时。 */
  const stages: TimelineSpanModel[] = []
  const inspSlots: InspSlot[] = []
  let cumulative = 0
  let subCount = 0

  stagesRaw.forEach((raw, i) => {
    const stage = asRecord(raw)
    if (!stage) return
    const ms = asNumber(stage.ms)
    const start = asNumber(stage.start) ?? cumulative
    const ratio = totalMs > 0 && ms !== null ? ms / totalMs : null
    stages.push({
      key: String(i),
      level: 0,
      name: asString(stage.name) ?? PLACEHOLDER,
      service: asString(stage.service),
      ms,
      start,
      status: typeof stage.status === 'string' ? stage.status : null,
      leftPct: start !== null && totalMs > 0 ? (start / totalMs) * 100 : null,
      widthPct: ratio === null ? null : Math.max(ratio * 100, ms !== null && ms > 0 ? 1.6 : 0),
      msLabel: msText(ms),
      hi: ratio !== null && ratio > 0.28,
    })
    inspSlots.push({
      key: String(i),
      level: 0,
      name: asString(stage.name) ?? PLACEHOLDER,
      insp: buildInsp(stage, runId, totalMs),
    })

    const subs = asArray(stage.subs)
    subCount += subs.length
    subs.forEach((subRaw, j) => {
      const sub = asRecord(subRaw)
      if (!sub) return
      const subMs = asNumber(sub.ms)
      const subStart = asNumber(sub.start) ?? start
      const subRatio = totalMs > 0 && subMs !== null ? subMs / totalMs : null
      stages.push({
        key: `${i}.${j}`,
        level: 1,
        name: asString(sub.name) ?? PLACEHOLDER,
        service: asString(sub.service),
        ms: subMs,
        start: subStart,
        status: typeof sub.status === 'string' ? sub.status : null,
        leftPct: subStart !== null && totalMs > 0 ? (subStart / totalMs) * 100 : null,
        widthPct: subRatio === null ? null : Math.max(subRatio * 100, subMs !== null && subMs > 0 ? 1 : 0),
        msLabel: msText(subMs),
        hi: subRatio !== null && subRatio > 0.28,
      })
      inspSlots.push({
        key: `${i}.${j}`,
        level: 1,
        name: asString(sub.name) ?? PLACEHOLDER,
        insp: buildInsp(sub, runId, totalMs),
      })
    })
    cumulative += ms ?? 0
  })

  /* 指标条：五项全部取自 trace 真实字段。 */
  const ttft = asNumber(trace.ttft)
  const tin = asNumber(trace.tin)
  const tout = asNumber(trace.tout)
  const recalled = asNumber(trace.recalled)
  const kept = asNumber(trace.kept)
  const cites = asNumber(trace.cites)
  const citedDocs = asNumber(trace.citedDocumentCount)
  const doneCount = stagesRaw.filter((raw) => stageMs(asRecord(raw) ?? {}) > 0).length

  const metrics: MetricModel[] = [
    {
      key: 'total',
      label: '总耗时',
      value: totalMs > 0 ? `${(totalMs / 1000).toFixed(2)}s` : PLACEHOLDER,
      sub: stagesRaw.length ? `${doneCount} / ${stagesRaw.length} 阶段完成` : PLACEHOLDER,
      ratio: totalMs > 0 ? 1 : null,
    },
    {
      key: 'ttft',
      label: '首 token',
      value: msText(ttft),
      sub:
        ttft !== null && totalMs > 0
          ? `占 ${((ttft / totalMs) * 100).toFixed(1)}%`
          : detail.status === 'run'
            ? '未开始'
            : PLACEHOLDER,
      ratio: ttft !== null && totalMs > 0 ? ttft / totalMs : null,
    },
    {
      key: 'tokens',
      label: 'Tokens',
      value: tin === null && tout === null ? PLACEHOLDER : nf((tin ?? 0) + (tout ?? 0)),
      sub: `${tin === null ? PLACEHOLDER : tin} in / ${tout === null ? PLACEHOLDER : tout} out`,
      ratio: tin !== null && tout !== null && tin + tout > 0 ? tout / (tin + tout) : null,
    },
    {
      key: 'recall',
      label: '召回',
      value: recalled !== null ? `${recalled} → ${kept ?? PLACEHOLDER}` : PLACEHOLDER,
      sub:
        recalled !== null && kept !== null
          ? `保留率 ${Math.round((kept / recalled) * 100)}%`
          : recalled !== null
            ? '已召回，中止前未保留'
            : '无命中',
      ratio: recalled !== null && kept !== null && recalled > 0 ? kept / recalled : null,
    },
    {
      key: 'cite',
      label: '引用',
      value: cites !== null && cites > 0 ? `${cites} 处` : PLACEHOLDER,
      sub: citedDocs !== null ? `覆盖 ${citedDocs} 篇文档` : PLACEHOLDER,
      ratio: recalled !== null && cites !== null && recalled > 0 ? cites / recalled : null,
    },
  ]

  /* 占比条：有耗时的阶段按比例分段。 */
  const share: ShareSegment[] = stagesRaw
    .map((raw) => {
      const stage = asRecord(raw) ?? {}
      const ms = stageMs(stage)
      return {
        ratio: totalMs > 0 ? ms / totalMs : 0,
        bad: stage.status === 'error',
        label: asString(stage.name) ?? '',
      }
    })
    .filter((s) => s.ratio > 0)

  /* 漏斗：候选 / 融合 / 保留 / 引用。 */
  const candidate = asNumber(trace.candidateCount) ?? recalled
  const funnel: FunnelCellModel[] = [
    { key: 'candidate', label: '候选', value: nf(candidate), unit: '条', ratio: candidate !== null ? 1 : null },
    {
      key: 'recalled',
      label: '融合',
      value: nf(recalled),
      unit: '条',
      ratio: candidate !== null && recalled !== null && candidate > 0 ? recalled / candidate : null,
    },
    {
      key: 'kept',
      label: '重排保留',
      value: nf(kept),
      unit: '条',
      ratio: recalled !== null && kept !== null && recalled > 0 ? kept / recalled : null,
    },
    {
      key: 'cites',
      label: '引用',
      value: nf(cites),
      unit: '处',
      ratio: recalled !== null && cites !== null && recalled > 0 ? cites / recalled : null,
    },
  ]

  /* 命中表：四列分数 BM25 / 向量 / RRF / CE。 */
  const scoreLabels = ['BM25', '向量', 'RRF', 'CE'] as const
  const scoreKeys = ['bm25', 'vec', 'rrf', 'ce'] as const
  const hits: HitRowModel[] = hitsRaw.map((raw, index) => {
    const rec = asRecord(raw) ?? {}
    const scores: HitScoreModel[] = scoreKeys.map((key, si) => {
      const value = asNumber(rec[key])
      return { label: scoreLabels[si], value, pct: value !== null ? Math.round(value * 100) : null }
    })
    return {
      n: asNumber(rec.n) ?? index + 1,
      doc: asString(rec.doc) ?? PLACEHOLDER,
      page: asNumber(rec.page),
      section: asString(rec.section),
      kept: rec.kept === true,
      drop: asString(rec.drop),
      scores,
    }
  })

  const answer = asString(trace.ans) ?? ''
  const status = detail.status
  const answerNote =
    status === 'ok' ? (answer ? 'grounded' : '未生成') : status === 'err' ? '未生成' : status === 'stopped' ? '已中止' : '等待检索'
  const hitsEmptyReason =
    status === 'err'
      ? '检索阶段失败，没有产生片段'
      : status === 'run'
        ? '检索进行中'
        : status === 'stopped'
          ? '中止前没有产出片段'
          : '没有命中片段'

  const keptEvidence = kept ?? hits.filter((h) => h.kept).length

  return {
    runId,
    status,
    statusLabel: statusLabelOf(status),
    statusTone: statusToneOf(status),
    startedLabel: formatStartedAt(asString(trace.started)),
    user: asString(trace.user) ?? PLACEHOLDER,
    ws: asString(trace.ws) ?? PLACEHOLDER,
    model: asString(trace.model) ?? PLACEHOLDER,
    stopLabel: trace.stopEnum !== undefined ? STOP_LABELS[String(trace.stopEnum)] ?? null : null,
    question: asString(trace.q) ?? '',
    rewritten: asString(trace.rewritten),
    metrics,
    share,
    stages,
    stageCount: stagesRaw.length,
    subCount,
    funnel,
    hits,
    hitsEmpty: hits.length === 0,
    hitsEmptyReason,
    answer,
    answerEmpty: answer === '',
    answerNote,
    citedCount: cites ?? 0,
    keptEvidence,
    inspSlots,
    payloadText: formatPayload(payload),
    hasData: status !== null || payload !== null,
    error: errorRecord
      ? {
          code: asString(errorRecord.code) ?? PLACEHOLDER,
          message: asString(errorRecord.message) ?? PLACEHOLDER,
          stage: asString(errorRecord.stage),
        }
      : null,
  }
}

/* -------------------------------------------------------------------------- */
/* JSON 语法分词（供载荷 pre 按基准着色）                                        */
/* -------------------------------------------------------------------------- */

export type JsonTokenKind = 'key' | 'str' | 'num' | 'lit' | 'plain'

export interface JsonToken {
  text: string
  kind: JsonTokenKind
}

const JSON_TOKEN_RE = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g

/** 把 JSON 文本切为 key / string / number / literal / plain 片段，拼接还原原文。 */
export function jsonTokens(text: string): JsonToken[] {
  const tokens: JsonToken[] = []
  let last = 0
  for (const match of text.matchAll(JSON_TOKEN_RE)) {
    const index = match.index ?? 0
    if (index > last) tokens.push({ text: text.slice(last, index), kind: 'plain' })
    if (match[1] !== undefined) {
      const colon = match[2] ?? ''
      tokens.push({ text: match[1] + colon, kind: match[2] ? 'key' : 'str' })
    }
    else if (match[3] !== undefined) tokens.push({ text: match[3], kind: 'lit' })
    else tokens.push({ text: match[4], kind: 'num' })
    last = index + match[0].length
  }
  if (last < text.length) tokens.push({ text: text.slice(last), kind: 'plain' })
  return tokens
}
