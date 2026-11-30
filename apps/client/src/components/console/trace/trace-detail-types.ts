export interface MetricModel {
  key: string
  label: string
  value: string
  sub: string
  ratio: number | null
  /** 完成态滚动动画的目标值；null 表示无真实数值，不播放。 */
  target: number | null
  /** 与基准 countUp 的 fmt 对齐；pair 时 suffix 为「→ 保留数」。 */
  format: 's2' | 'ms' | 'int' | 'cite' | 'pair'
  suffix: string | null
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
  spanId: string | null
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
  chunkId: string
  documentId: string
  revisionId: string
  doc: string
  page: number | null
  section: string | null
  text: string
  matchedBy: string[]
  kept: boolean
  drop: string | null
  /** 证据原文头部展示的重排分：优先 CE，无 CE 用 RRF；都没有为 null。 */
  score: number | null
  scores: HitScoreModel[]
}

export interface KvRowModel {
  k: string
  v: string
  mono: boolean
}

/** 检索明细：只收后端真实采集到的字段，缺字段给「—」由渲染层统一处理。 */
export interface RetrievalRowModel {
  k: string
  v: string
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
  startedLabel: string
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
  retrievalRows: RetrievalRowModel[]
  hits: HitRowModel[]
  hitsEmpty: boolean
  hitsEmptyReason: string
  answer: string
  answerEmpty: boolean
  answerNote: string
  citedCount: number | null
  keptEvidence: number
  inspSlots: InspSlot[]
  payloadText: string
  hasData: boolean
  error: { code: string; message: string; stage: string | null } | null
}

/** 详情入参形状：与 fetchRunDetail 返回结构对齐，纯逻辑不引用 api 层。 */
export interface TraceDetailInput {
  status: string | null
  payload: Record<string, unknown> | null
}

export interface MetricMotion {
  target: number
  format: MetricModel['format']
  suffix: string | null
}
