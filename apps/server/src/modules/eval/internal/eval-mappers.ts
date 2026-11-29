import type {
  EvalActivityRow,
  EvalCaseRow,
  EvalConfigVersionRow,
  EvalCostDayRow,
  EvalDatasetVersionRow,
  EvalIndexVersionRow,
  EvalMetricVersionSummary,
  EvalPresetRow,
  EvalPriceRow,
  EvalPromptRow,
  EvalRunRow,
  EvalTodoRow
} from '@kore/share-type'
import { computeVpass, layerScores } from '@kore/share-type'

export type Row = Record<string, unknown>

export function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString()
  // pg 默认把 date 列解析成 Date；少数驱动/测试替身给字符串，统一补齐成可解析的 ISO。
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00:00.000Z`
  return String(value)
}

export function num(value: unknown): number {
  return Number(value)
}

export function nullableNum(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value)
}

export function toRunRow(row: Row): EvalRunRow {
  return {
    id: String(row.id),
    status: String(row.status) as EvalRunRow['status'],
    progress: num(row.progress),
    configLabel: String(row.config_label),
    indexLabel: String(row.index_label),
    datasetLabel: String(row.dataset_label),
    passRate: nullableNum(row.pass_rate),
    p95Seconds: nullableNum(row.p95_seconds),
    costCny: num(row.cost_cny),
    startedAt: iso(row.started_at),
    stage: String(row.stage)
  }
}

export function toActivityRow(row: Row): EvalActivityRow {
  return {
    id: String(row.id),
    occurredAt: iso(row.occurred_at),
    message: String(row.message),
    kind: String(row.kind)
  }
}

export function toTodoRow(row: Row): EvalTodoRow {
  return {
    id: String(row.id),
    severity: String(row.severity) as EvalTodoRow['severity'],
    title: String(row.title),
    detail: String(row.detail),
    targetPage: String(row.target_page),
    actionLabel: String(row.action_label),
    needsAction: row.needs_action === true
  }
}

export function toConfigVersionRow(row: Row): EvalConfigVersionRow {
  return {
    id: String(row.id),
    label: String(row.label),
    note: String(row.note),
    params: row.params as EvalConfigVersionRow['params'],
    createdAt: iso(row.created_at),
    createdBy: String(row.created_by),
    current: row.is_current === true
  }
}

export function toPresetRow(row: Row): EvalPresetRow {
  return {
    id: String(row.id),
    name: String(row.name),
    model: String(row.model),
    judge: String(row.judge),
    temperature: num(row.temperature),
    maxTokens: num(row.max_tokens),
    note: String(row.note),
    lastUsedAt: row.last_used_at === null ? null : iso(row.last_used_at)
  }
}

export function toIndexVersionRow(row: Row): EvalIndexVersionRow {
  return {
    id: String(row.id),
    label: String(row.label),
    embedding: String(row.embedding),
    dimensions: num(row.dimensions),
    chunkSize: num(row.chunk_size),
    overlap: num(row.overlap),
    splitter: String(row.splitter),
    documentCount: num(row.document_count),
    chunkCount: num(row.chunk_count),
    storageBytes: num(row.storage_bytes),
    status: String(row.status) as EvalIndexVersionRow['status'],
    current: row.is_current === true,
    createdAt: iso(row.created_at)
  }
}

export function toDatasetVersionRow(row: Row): EvalDatasetVersionRow {
  return {
    id: String(row.id),
    label: String(row.label),
    name: String(row.name),
    caseCount: num(row.case_count),
    factCount: num(row.fact_count),
    multiCount: num(row.multi_count),
    refusalCount: num(row.refusal_count),
    source: String(row.source),
    goldFactCount: num(row.gold_fact_count),
    judgeMethod: String(row.judge_method),
    current: row.is_current === true,
    createdAt: iso(row.created_at)
  }
}

export function toPromptRow(row: Row, variables: Array<{ key: string; value: string }>, history: EvalPromptRow['history']): EvalPromptRow {
  return {
    key: String(row.key),
    name: String(row.name),
    note: String(row.note),
    version: String(row.current_label),
    body: String(row.body),
    variables,
    history
  }
}

export function toCaseRow(row: Row): EvalCaseRow {
  return {
    id: String(row.case_key),
    question: String(row.question),
    kind: String(row.kind) as EvalCaseRow['kind'],
    score: nullableNum(row.score),
    passed: row.passed === null ? null : row.passed === true
  }
}

export function toMetricVersionSummary(row: Row): EvalMetricVersionSummary {
  const metrics = row.metrics as EvalMetricVersionSummary['metrics']
  return {
    id: String(row.id),
    sha: String(row.sha),
    kind: String(row.kind),
    caseCount: num(row.case_count),
    tokensLabel: String(row.tokens_label),
    costCny: num(row.cost_cny),
    durationMs: num(row.duration_ms),
    metrics,
    vpass: computeVpass(metrics),
    layers: layerScores(metrics),
    createdAt: iso(row.created_at)
  }
}

export function toPriceRow(row: Row, usageLabel: string, monthCost: number | null): EvalPriceRow {
  return {
    id: String(row.id),
    operation: String(row.operation),
    provider: String(row.provider),
    model: String(row.model),
    unitPriceCny: num(row.unit_price_cny),
    unitLabel: String(row.unit_label),
    monthUsageLabel: usageLabel,
    monthCostCny: monthCost,
    updatedAt: iso(row.created_at)
  }
}

export function toCostDayRow(row: Row): EvalCostDayRow {
  return {
    date: iso(row.day),
    costCny: num(row.cost_cny),
    complete: row.complete === true
  }
}
