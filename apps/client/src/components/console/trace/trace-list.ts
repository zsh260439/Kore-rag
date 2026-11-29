import { PLACEHOLDER, type TraceRow } from './trace-model'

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

export type TraceQueryField = 'status' | 'mode' | 'model' | 'id' | 'conv'

export interface TraceQueryFilter {
  key: TraceQueryField
  value: string
}

export interface TraceQuery {
  terms: string[]
  filters: TraceQueryFilter[]
  /** 未识别的 `field:value` 保留原文，仍作为自由词参与匹配，不静默丢弃。 */
  unknown: string[]
}

const QUERY_FIELDS: TraceQueryField[] = ['status', 'mode', 'model', 'id', 'conv']

/**
 * 解析检索式：空格分词为 AND；`field:value` 仅在白名单字段生效，
 * 其余带冒号的词原样作为自由词。外部输入只在入口解析一次。
 */
export function parseTraceQuery(input: string): TraceQuery {
  const terms: string[] = []
  const filters: TraceQueryFilter[] = []
  const unknown: string[] = []
  for (const token of input.trim().split(/\s+/).filter(Boolean)) {
    const colon = token.indexOf(':')
    if (colon > 0) {
      const key = token.slice(0, colon).toLowerCase()
      const value = token.slice(colon + 1).toLowerCase()
      const field = QUERY_FIELDS.find((item) => item === key)
      if (field !== undefined && value !== '') {
        filters.push({ key: field, value })
        continue
      }
      unknown.push(token)
      terms.push(token.toLowerCase())
      continue
    }
    terms.push(token.toLowerCase())
  }
  return { terms, filters, unknown }
}

function matchesFilter(row: TraceRow, filter: TraceQueryFilter): boolean {
  switch (filter.key) {
    case 'status':
      return row.status?.toLowerCase().includes(filter.value) ?? false
    case 'mode':
      return row.mode.toLowerCase().includes(filter.value)
    case 'model':
      return row.model.toLowerCase().includes(filter.value)
    case 'id':
      return row.runId.toLowerCase().includes(filter.value)
    case 'conv':
      return row.conversationId.toLowerCase().includes(filter.value)
  }
}

/** 列表筛选：状态桶 + 多词 AND + 字段限定；无查询词只走状态。 */
export function filterRows(rows: TraceRow[], filter: TraceFilterKey, query: string): TraceRow[] {
  const parsed = parseTraceQuery(query)
  return rows.filter((row) => {
    if (filter !== 'all' && row.status !== filter) return false
    if (!parsed.filters.every((item) => matchesFilter(row, item))) return false
    return parsed.terms.every((term) => row.searchText.includes(term))
  })
}

/** 列表主标题：优先真实问题；无问题文本退回 runId，不编造业务标题。 */
export function traceTitleOf(row: TraceRow): string {
  return row.query === PLACEHOLDER ? row.runId : row.query
}

/** 列表批处理标题：每行取真实问题，无问题时退回 runId。 */
export function withTraceTitles(rows: TraceRow[]): TraceRow[] {
  return rows.map((row) => ({ ...row, title: traceTitleOf(row) }))
}

/** 列表加载完成后的默认选中：有数据即选第一条，无数据保持未选中。 */
export function defaultTraceRunId(rows: TraceRow[]): string | null {
  return rows[0]?.runId ?? null
}

