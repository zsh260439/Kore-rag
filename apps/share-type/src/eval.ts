/** 十一项指标；无样本 / 无 usage 时为 null，UI 显示 —，不得用 0 补齐（06 §1.3）。 */
export type EvalMetrics = Record<
  | 'recallK'
  | 'ctxRecall'
  | 'mrr'
  | 'ctxPrec'
  | 'ndcg'
  | 'faith'
  | 'ansRel'
  | 'halluc'
  | 'p95'
  | 'costPerQ'
  | 'fallback',
  number | null
>

export const EVAL_METRIC_WEIGHTS: Record<keyof EvalMetrics, number> = {
  recallK: 0.16,
  ctxRecall: 0.12,
  mrr: 0.1,
  ctxPrec: 0.1,
  ndcg: 0.08,
  faith: 0.12,
  ansRel: 0.08,
  halluc: 0.08,
  p95: 0.08,
  costPerQ: 0.04,
  fallback: 0.04
}

export interface EvalLayerScore {
  label: string
  weight: number
  score: number | null
}

/** 十一项的展示元数据：分组、名称、单位、是否越低越好。指标口径与权重见上表。 */
export interface EvalMetricMeta {
  key: keyof EvalMetrics
  label: string
  sub: string
  group: string
  unit: '%' | '' | 's' | 'cny'
  digits: number
  lower: boolean
}

export const EVAL_METRIC_GROUPS: Array<{ id: string; label: string; keys: Array<keyof EvalMetrics> }> = [
  { id: 'recall', label: '召回层', keys: ['recallK', 'ctxRecall'] },
  { id: 'rank', label: '检索层', keys: ['mrr', 'ctxPrec', 'ndcg'] },
  { id: 'gen', label: '生成层', keys: ['faith', 'ansRel', 'halluc'] },
  { id: 'ops', label: '其他', keys: ['p95', 'costPerQ', 'fallback'] }
]

export const EVAL_METRIC_META: Record<keyof EvalMetrics, EvalMetricMeta> = {
  recallK: { key: 'recallK', label: 'Recall@k', sub: '基础覆盖率', group: 'recall', unit: '%', digits: 1, lower: false },
  ctxRecall: { key: 'ctxRecall', label: 'Context Recall', sub: '上下文事实召回率', group: 'recall', unit: '%', digits: 1, lower: false },
  mrr: { key: 'mrr', label: 'MRR', sub: '首条命中位置', group: 'rank', unit: '', digits: 3, lower: false },
  ctxPrec: { key: 'ctxPrec', label: 'Context Precision', sub: '上下文精准度', group: 'rank', unit: '%', digits: 1, lower: false },
  ndcg: { key: 'ndcg', label: 'NDCG@10', sub: '排序质量', group: 'rank', unit: '', digits: 3, lower: false },
  faith: { key: 'faith', label: 'Faithfulness', sub: '忠实度', group: 'gen', unit: '%', digits: 1, lower: false },
  ansRel: { key: 'ansRel', label: 'Answer Relevancy', sub: '答案相关性', group: 'gen', unit: '%', digits: 1, lower: false },
  halluc: { key: 'halluc', label: 'Hallucination', sub: '幻觉率', group: 'gen', unit: '%', digits: 1, lower: true },
  p95: { key: 'p95', label: 'p95 延迟', sub: '端到端', group: 'ops', unit: 's', digits: 1, lower: true },
  costPerQ: { key: 'costPerQ', label: '单问 token 成本', sub: '', group: 'ops', unit: 'cny', digits: 3, lower: true },
  fallback: { key: 'fallback', label: '降级 / 重试率', sub: '链路稳定性', group: 'ops', unit: '%', digits: 1, lower: true }
}

/** 06 §7：各项归一到 0–100，越低越好项取补，clamp 到 [0,100]。 */
const LAYER_KEYS: Array<{ label: string; keys: Array<keyof EvalMetrics> }> = [
  { label: '召回', keys: EVAL_METRIC_GROUPS[0].keys },
  { label: '检索', keys: EVAL_METRIC_GROUPS[1].keys },
  { label: '生成', keys: EVAL_METRIC_GROUPS[2].keys },
  { label: '其他', keys: EVAL_METRIC_GROUPS[3].keys }
]

const clamp100 = (value: number): number => Math.max(0, Math.min(100, value))

function scoreOf(key: keyof EvalMetrics, value: number): number {
  switch (key) {
    case 'mrr':
    case 'ndcg':
      return value * 100
    case 'halluc':
      return 100 - value
    case 'p95':
      return clamp100(((14 - value) / 8) * 100)
    case 'costPerQ':
      return clamp100(((0.03 - value) / 0.018) * 100)
    case 'fallback':
      return clamp100((1 - value / 10) * 100)
    default:
      return value
  }
}

/** 四层小计：层内权重归一后加权；任一项为 null 该层为 null。 */
export function layerScores(metrics: EvalMetrics): EvalLayerScore[] {
  return LAYER_KEYS.map(({ label, keys }) => {
    const weight = keys.reduce((sum, key) => sum + EVAL_METRIC_WEIGHTS[key], 0)
    const values = keys.map((key) => metrics[key])
    const score = values.some((value) => value === null)
      ? null
      : keys.reduce(
          (sum, key) => sum + EVAL_METRIC_WEIGHTS[key] * scoreOf(key, metrics[key] as number),
          0
        ) / weight
    return { label, weight: Math.round(weight * 100), score }
  })
}

/** 06 §7：任一必需指标为 null 时 vpass 为 null，不按剩余权重折算。 */
export function computeVpass(metrics: EvalMetrics): number | null {
  const keys = Object.keys(EVAL_METRIC_WEIGHTS) as Array<keyof EvalMetrics>
  if (keys.some((key) => metrics[key] === null)) return null
  return keys.reduce(
    (sum, key) => sum + EVAL_METRIC_WEIGHTS[key] * scoreOf(key, metrics[key] as number),
    0
  )
}

export interface EvalConfigField {
  key: string
  label: string
  unit?: string
  type: 'number' | 'text' | 'bool'
}

export interface EvalConfigGroup {
  id: string
  label: string
  fields: EvalConfigField[]
}

export function evalConfigFields(): EvalConfigGroup[] {
  return [
    {
      id: 'retrieval',
      label: '检索',
      fields: [
        { key: 'topK', label: 'Top-K 召回', unit: '条', type: 'number' },
        { key: 'rerank', label: 'Cross-Encoder 重排', type: 'bool' },
        { key: 'rerankTopN', label: '重排保留', unit: '条', type: 'number' },
        { key: 'threshold', label: '证据阈值', type: 'text' },
        { key: 'rewrite', label: '查询改写', type: 'bool' }
      ]
    },
    {
      id: 'gen',
      label: '生成',
      fields: [
        { key: 'model', label: '回答模型', type: 'text' },
        { key: 'temperature', label: '温度', type: 'number' },
        { key: 'maxTokens', label: '最大输出', unit: 'tokens', type: 'number' }
      ]
    },
    {
      id: 'judge',
      label: '评测',
      fields: [{ key: 'judge', label: 'Judge 模型', type: 'text' }]
    },
    {
      id: 'index',
      label: '索引',
      fields: [
        { key: 'embedding', label: 'Embedding 模型', type: 'text' },
        { key: 'dim', label: '维度', type: 'number' },
        { key: 'chunk', label: 'Chunk 大小', unit: 'tokens', type: 'number' },
        { key: 'overlap', label: '重叠', unit: 'tokens', type: 'number' },
        { key: 'splitter', label: '切分策略', type: 'text' }
      ]
    }
  ]
}

/* ───────────────────────── DTO ───────────────────────── */

export interface EvalMetricVersionSummary {
  id: string
  sha: string
  kind: string
  caseCount: number
  tokensLabel: string
  costCny: number
  durationMs: number
  metrics: EvalMetrics
  /** 服务端按 06 §7 计算，前端只用于绘图与展示。 */
  vpass: number | null
  /** 四层小计，服务端计算；前端只做展示。 */
  layers: EvalLayerScore[]
  createdAt: string
}

export interface EvalMetricVersionDetail extends EvalMetricVersionSummary {
  opt: string
  files: string
  vpass: number | null
  layers: EvalLayerScore[]
  deltas: Record<keyof EvalMetrics, number | null>
}

export interface EvalRunRow {
  id: string
  status: 'running' | 'ok' | 'err' | 'stop'
  progress: number
  configLabel: string
  indexLabel: string
  datasetLabel: string
  passRate: number | null
  p95Seconds: number | null
  costCny: number
  startedAt: string
  stage: string
}

export interface EvalCostBreakdownRow {
  operation: 'generation' | 'judge' | 'embedding' | 'rerank'
  label: string
  costCny: number
  share: number
}

export interface EvalOverview {
  vpass: number | null
  currentVersion: string | null
  layers: EvalLayerScore[]
  recentRuns: EvalRunRow[]
  monthCostCny: number
  costBreakdown: EvalCostBreakdownRow[]
  currentScope: {
    caseCount: number | null
    tokensLabel: string | null
    costCny: number | null
    durationMs: number | null
  }
}

export interface EvalActivityRow {
  id: string
  occurredAt: string
  message: string
  kind: string
}

export interface EvalTodoRow {
  id: string
  severity: 'warn' | 'err' | 'info'
  title: string
  detail: string
  targetPage: string
  actionLabel: string
  /** true 计入页头「X 项需要处理」，false 计入「Y 项提示」。 */
  needsAction: boolean
}

export interface EvalStageTiming {
  name: string
  doneCount: number
  totalCount: number
  ms: number
}

export interface EvalTaskDetail {
  run: EvalRunRow
  stages: EvalStageTiming[]
  bottleneck: string
  bindings: { config: string; index: string; dataset: string; preset: string }
  cost: { generation: number; judge: number; retrieval: number; total: number }
}

export interface EvalReportBucket {
  label: string
  count: number
}

export interface EvalReportTypeRow {
  kind: 'fact' | 'multi' | 'refusal'
  label: string
  count: number
  passed: number
  averageScore: number | null
}

export interface EvalReportFailure {
  caseId: string
  question: string
  score: number | null
  why: string
}

export interface EvalReport {
  taskId: string
  configLabel: string
  indexLabel: string
  datasetLabel: string
  caseCount: number
  buckets: EvalReportBucket[]
  averageScore: number | null
  failureCount: number
  types: EvalReportTypeRow[]
  failures: EvalReportFailure[]
}

export interface EvalCaseRow {
  id: string
  question: string
  kind: 'fact' | 'multi' | 'refusal'
  score: number | null
  passed: boolean | null
}

export interface EvalCaseSpan {
  name: string
  ms: number
  note: string
}

export interface EvalCaseEvidence {
  document: string
  snippet: string
  score: number | null
}

export interface EvalCaseDetail extends EvalCaseRow {
  answer: string
  why: string
  datasetLabel: string
  taskId: string
  /** 评测执行时对应的链路 run；未执行或历史种子无关联时为 null。 */
  runId: string | null
  /** 当前 answer 字段是数据集参考答案，还是模型生成的回答。 */
  answerKind: 'ground_truth' | 'answer'
  spans: EvalCaseSpan[]
  evidence: EvalCaseEvidence[]
}

export type EvalConfigParams = Record<string, string | number | boolean>

export interface EvalConfigVersionRow {
  id: string
  label: string
  note: string
  params: EvalConfigParams
  createdAt: string
  createdBy: string
  current: boolean
}

export interface EvalPresetRow {
  id: string
  name: string
  model: string
  judge: string
  temperature: number
  maxTokens: number
  note: string
  lastUsedAt: string | null
}

export interface EvalConfigState {
  current: EvalConfigVersionRow | null
  params: EvalConfigParams
  versions: EvalConfigVersionRow[]
  presets: EvalPresetRow[]
}

export interface EvalIndexVersionRow {
  id: string
  label: string
  embedding: string
  dimensions: number
  chunkSize: number
  overlap: number
  splitter: string
  documentCount: number
  chunkCount: number
  storageBytes: number
  status: 'ok' | 'dirty' | 'err'
  current: boolean
  createdAt: string
}

export interface EvalPromptVariable {
  key: string
  value: string
}

export interface EvalPromptHistoryRow {
  label: string
  createdAt: string
}

export interface EvalPromptRow {
  key: string
  name: string
  note: string
  version: string
  body: string
  variables: EvalPromptVariable[]
  history: EvalPromptHistoryRow[]
}

export interface EvalDatasetVersionRow {
  id: string
  label: string
  name: string
  caseCount: number
  factCount: number
  multiCount: number
  refusalCount: number
  source: string
  goldFactCount: number
  judgeMethod: string
  current: boolean
  createdAt: string
}

export interface EvalCostDayRow {
  date: string
  costCny: number
  complete: boolean
}

export interface EvalCostRunRow {
  taskId: string
  configLabel: string
  indexLabel: string
  caseCount: number
  generationCny: number
  judgeCny: number
  retrievalCny: number
  totalCny: number
}

export interface EvalCostSummary {
  monthCostCny: number
  /** 本月评测 run 次数；无月度汇总时为 null，UI 显示 —。 */
  runCount: number | null
  costPerQuestionCny: number | null
  monthOverMonthCny: number | null
  /** 预测月末支出；Demo 页头「预测月末 ¥182」由服务端下发，前端不推算。 */
  forecastCny: number | null
  days: EvalCostDayRow[]
  runs: EvalCostRunRow[]
  breakdown: EvalCostBreakdownRow[]
}

export interface EvalPriceRow {
  id: string
  operation: string
  provider: string
  model: string
  unitPriceCny: number
  unitLabel: string
  monthUsageLabel: string
  monthCostCny: number | null
  updatedAt: string
}

/** 文档库行：直接读知识域真实文档与 chunk 计数，不复制文档内容。 */
export interface EvalDocumentRow {
  id: string
  name: string
  ext: string | null
  pageCount: number
  chunkCount: number
  status: string
  updatedAt: string
}

export interface EvalDocsResponse {
  documents: EvalDocumentRow[]
  chunkCount: number
  indexLabel: string | null
  missingSourceCount: number
}

export interface ImportEvalCasesBody {
  name: string
  cases: Array<{
    key: string
    question: string
    kind: 'fact' | 'multi' | 'refusal'
    answer: string
    score: number | null
    passed: boolean | null
    why: string
    evidence: EvalCaseEvidence[]
  }>
}

export interface CreateEvalTaskBody {
  configLabel: string
  indexLabel: string
  datasetLabel: string
  presetId?: string
}

export interface SaveEvalConfigBody {
  params: EvalConfigParams
}

export interface CreateEvalIndexBody {
  embedding: string
  dimensions: number
  chunkSize: number
  overlap: number
  splitter: string
}

export interface SaveEvalPromptBody {
  body: string
  variables: EvalPromptVariable[]
}
