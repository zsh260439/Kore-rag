import { reactive } from 'vue'
import type {
  EvalActivityRow,
  EvalConfigState,
  EvalCostSummary,
  EvalDatasetVersionRow,
  EvalDocsResponse,
  EvalIndexVersionRow,
  EvalMetricVersionSummary,
  EvalOverview,
  EvalPriceRow,
  EvalPromptRow,
  EvalReport,
  EvalRunRow,
  EvalTodoRow
} from '@kore/share-type'
import {
  fetchEvalActivities,
  fetchEvalConfig,
  fetchEvalCost,
  fetchEvalDatasets,
  fetchEvalDocs,
  fetchEvalIndexVersions,
  fetchEvalMetricVersions,
  fetchEvalOverview,
  fetchEvalPrices,
  fetchEvalPrompts,
  fetchEvalReport,
  fetchEvalTasks,
  fetchEvalTodos
} from '@/api/eval'

export interface EvalState {
  loading: boolean
  loaded: boolean
  overview: EvalOverview | null
  versions: EvalMetricVersionSummary[]
  activities: EvalActivityRow[]
  todos: EvalTodoRow[]
  tasks: EvalRunRow[]
  report: EvalReport | null
  config: EvalConfigState | null
  indexVersions: EvalIndexVersionRow[]
  prompts: EvalPromptRow[]
  datasets: EvalDatasetVersionRow[]
  docs: EvalDocsResponse | null
  cost: EvalCostSummary | null
  prices: EvalPriceRow[]
}

export const evalState = reactive<EvalState>({
  loading: true,
  loaded: false,
  overview: null,
  versions: [],
  activities: [],
  todos: [],
  tasks: [],
  report: null,
  config: null,
  indexVersions: [],
  prompts: [],
  datasets: [],
  docs: null,
  cost: null,
  prices: []
})

/** 一次性并发拉取 13 页所需数据；任一端点不可达时该字段保持 null/空，不造数。 */
export async function loadEvalState(): Promise<void> {
  evalState.loading = true
  const [
    overview,
    versions,
    activities,
    todos,
    tasks,
    report,
    config,
    indexVersions,
    prompts,
    datasets,
    docs,
    cost,
    prices
  ] = await Promise.all([
    fetchEvalOverview(),
    fetchEvalMetricVersions(),
    fetchEvalActivities(),
    fetchEvalTodos(),
    fetchEvalTasks(),
    fetchEvalReport(),
    fetchEvalConfig(),
    fetchEvalIndexVersions(),
    fetchEvalPrompts(),
    fetchEvalDatasets(),
    fetchEvalDocs(),
    fetchEvalCost(),
    fetchEvalPrices()
  ])
  Object.assign(evalState, {
    overview,
    versions: versions ?? [],
    activities: activities ?? [],
    todos: todos ?? [],
    tasks: tasks ?? [],
    report,
    config,
    indexVersions: indexVersions ?? [],
    prompts: prompts ?? [],
    datasets: datasets ?? [],
    docs,
    cost,
    prices: prices ?? [],
    loading: false,
    loaded: true
  })
}

/** 写操作后按需刷新受影响的分区，避免整页重新拉取。 */
export async function refreshTasks(): Promise<void> {
  evalState.tasks = (await fetchEvalTasks()) ?? []
  evalState.overview = await fetchEvalOverview()
  evalState.cost = await fetchEvalCost()
}

export async function refreshReport(taskId?: string): Promise<void> {
  evalState.report = await fetchEvalReport(taskId)
}

export async function refreshConfig(): Promise<void> {
  evalState.config = await fetchEvalConfig()
}

export async function refreshIndexVersions(): Promise<void> {
  evalState.indexVersions = (await fetchEvalIndexVersions()) ?? []
  evalState.overview = await fetchEvalOverview()
}

export async function refreshPrompts(): Promise<void> {
  evalState.prompts = (await fetchEvalPrompts()) ?? []
}

export async function refreshDatasets(): Promise<void> {
  evalState.datasets = (await fetchEvalDatasets()) ?? []
  evalState.report = await fetchEvalReport()
}

export async function refreshPrices(): Promise<void> {
  evalState.prices = (await fetchEvalPrices()) ?? []
  evalState.overview = await fetchEvalOverview()
}
