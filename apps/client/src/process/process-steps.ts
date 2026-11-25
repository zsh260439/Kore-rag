/**
 * 真实 run 事件归约出的过程步骤模型。
 * 标题/副标题/正文/耗时/状态全部来自事件真实值；无来源落 null，展示层按 null 渲染「—」，不补造思考内容。
 */

export type ProcessStepType = 'think' | 'tool'
export type ProcessStepState = 'run' | 'done' | 'failed'

export interface ProcessStepPayloadRow {
  label: string
  value: string
}

export interface ProcessStep {
  id: string
  type: ProcessStepType
  title: string
  sub: string | null
  text: string | null
  ms: number | null
  state: ProcessStepState
  icon: string
  payload: ProcessStepPayloadRow[]
}

const STAGE_META: Record<string, { title: string; type: ProcessStepType; icon: string }> = {
  prepare_run: { title: '准备运行', type: 'think', icon: 'i-spark' },
  rewrite_query: { title: '查询改写', type: 'think', icon: 'i-spark' },
  hybrid_retrieval: { title: '混合检索', type: 'tool', icon: 'i-db' },
  answer_generation: { title: '生成回答', type: 'tool', icon: 'i-doc' }
}

const THINK_META = { title: '思考', type: 'think' as const, icon: 'i-spark' }
const TOOL_META = { title: '检索', type: 'tool' as const, icon: 'i-db' }

/** 副标题走中文语义（对齐 Demo），不外露后端 service 英文名；未知 service 落 null 不臆造。 */
const SERVICE_LABELS: Record<string, string> = {
  runs: '运行编排',
  query: '查询处理',
  retrieval: '知识库检索',
  generation: '答案生成',
  knowledge: '知识库',
  agent: '智能体'
}

const ROUTE_LABELS: Record<string, string> = {
  knowledge: '知识库',
  web: '联网',
  mixed: '混合'
}

export function serviceLabelOf(service: string): string | null {
  return SERVICE_LABELS[service] ?? null
}

export function routeLabelOf(route: string): string | null {
  return ROUTE_LABELS[route] ?? null
}

/** stage 名 → 步骤标题/类型/图标；未知 stage 按 service 归入思考或工具步。 */
export function stageMetaOf(name: string, service: string): { title: string; type: ProcessStepType; icon: string } {
  const known = STAGE_META[name]
  if (known) return known
  return service === 'retrieval' || service === 'generation' ? TOOL_META : THINK_META
}

const OUTPUT_LABELS: Record<string, string> = {
  candidateCount: '候选',
  recalled: '召回',
  kept: '保留',
  gate: '门禁',
  chunks: '分片',
  genMs: '生成耗时',
  aborted: '中止',
  empty: '空响应'
}

function formatOutputValue(key: string, raw: unknown): string | null {
  if (raw === null || raw === undefined) return null
  if (key === 'gate' && typeof raw === 'object') {
    const status = String((raw as Record<string, unknown>).status ?? '')
    return status || null
  }
  if (typeof raw === 'number') return Number.isFinite(raw) ? String(raw) : null
  if (typeof raw === 'boolean') return raw ? '是' : null
  return String(raw)
}

/** stage.completed output → 真实指标键值行；未知键与空值不进步骤。 */
export function payloadRowsOf(output: Record<string, unknown>): ProcessStepPayloadRow[] {
  const rows: ProcessStepPayloadRow[] = []
  for (const [key, raw] of Object.entries(output)) {
    const label = OUTPUT_LABELS[key]
    if (!label) continue
    const value = formatOutputValue(key, raw)
    if (value !== null) rows.push({ label, value })
  }
  return rows
}

export function formatMs(ms: number | null): string {
  return ms === null ? '—' : `${Math.round(ms)}ms`
}
