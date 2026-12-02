import type {
  CreateEvalIndexBody,
  CreateEvalTaskBody,
  EvalActivityRow,
  EvalCaseDetail,
  EvalCaseRow,
  EvalConfigParams,
  EvalConfigState,
  EvalConfigVersionRow,
  EvalCostSummary,
  EvalDatasetVersionRow,
  EvalDocsResponse,
  EvalIndexVersionRow,
  EvalMetricVersionDetail,
  EvalMetricVersionSummary,
  EvalOverview,
  EvalPriceRow,
  EvalPromptRow,
  EvalReport,
  EvalRunRow,
  EvalTaskDetail,
  EvalTodoRow,
  ImportEvalCasesBody,
  SaveEvalPromptBody
} from '@kore/share-type'
import { resolveBaseUrl } from './chat-transport'
import { getJson } from './http-get'

export type EvalWriteResult<T> =
  | ({ ok: true } & T)
  | { ok: false; status: number; code: string; message: string }

async function writeJson<T>(
  path: string,
  method: 'POST' | 'PUT' | 'DELETE',
  body?: object,
  baseUrl?: string
): Promise<EvalWriteResult<T>> {
  try {
    const response = await fetch(`${resolveBaseUrl(baseUrl)}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
    const raw = (await response.json()) as { ok?: boolean; code?: string; message?: string } & T
    if (response.ok && raw.ok === true) return raw as { ok: true } & T
    return {
      ok: false,
      status: response.status,
      code: raw.code ?? 'PROVIDER_ERROR',
      message: raw.message ?? '服务端未返回原因'
    }
  } catch {
    return { ok: false, status: 0, code: 'NETWORK_ERROR', message: '网络异常，操作未提交' }
  }
}

export async function fetchEvalOverview(baseUrl?: string): Promise<EvalOverview | null> {
  return getJson<EvalOverview>('/api/eval/overview', baseUrl)
}

export async function fetchEvalMetricVersions(
  baseUrl?: string
): Promise<EvalMetricVersionSummary[] | null> {
  const raw = await getJson<{ versions: EvalMetricVersionSummary[] }>(
    '/api/eval/metric-versions',
    baseUrl
  )
  return raw?.versions ?? null
}

export async function fetchEvalMetricVersion(
  id: string,
  baseUrl?: string
): Promise<EvalMetricVersionDetail | null> {
  return getJson<EvalMetricVersionDetail>(
    `/api/eval/metric-versions/${encodeURIComponent(id)}`,
    baseUrl
  )
}

export async function fetchEvalActivities(baseUrl?: string): Promise<EvalActivityRow[] | null> {
  const raw = await getJson<{ activities: EvalActivityRow[] }>('/api/eval/activities', baseUrl)
  return raw?.activities ?? null
}

export async function fetchEvalTodos(baseUrl?: string): Promise<EvalTodoRow[] | null> {
  const raw = await getJson<{ todos: EvalTodoRow[] }>('/api/eval/todos', baseUrl)
  return raw?.todos ?? null
}

export async function fetchEvalTasks(
  status?: string,
  baseUrl?: string
): Promise<EvalRunRow[] | null> {
  const query = status === undefined ? '' : `?status=${encodeURIComponent(status)}`
  const raw = await getJson<{ tasks: EvalRunRow[] }>(`/api/eval/tasks${query}`, baseUrl)
  return raw?.tasks ?? null
}

export async function fetchEvalTask(id: string, baseUrl?: string): Promise<EvalTaskDetail | null> {
  return getJson<EvalTaskDetail>(`/api/eval/tasks/${encodeURIComponent(id)}`, baseUrl)
}

export function createEvalTask(
  body: CreateEvalTaskBody,
  baseUrl?: string
): Promise<EvalWriteResult<EvalRunRow>> {
  return writeJson('/api/eval/tasks', 'POST', body, baseUrl)
}

export function cancelEvalTask(
  id: string,
  baseUrl?: string
): Promise<EvalWriteResult<EvalRunRow>> {
  return writeJson(`/api/eval/tasks/${encodeURIComponent(id)}/cancel`, 'POST', undefined, baseUrl)
}

export function resumeEvalTask(
  id: string,
  baseUrl?: string
): Promise<EvalWriteResult<EvalRunRow>> {
  return writeJson(`/api/eval/tasks/${encodeURIComponent(id)}/resume`, 'POST', undefined, baseUrl)
}

export function deleteEvalTask(
  id: string,
  baseUrl?: string
): Promise<EvalWriteResult<{ id: string; deleted: boolean }>> {
  return writeJson(`/api/eval/tasks/${encodeURIComponent(id)}`, 'DELETE', undefined, baseUrl)
}

export async function fetchEvalReport(
  taskId?: string,
  baseUrl?: string
): Promise<EvalReport | null> {
  const query = taskId === undefined ? '' : `?taskId=${encodeURIComponent(taskId)}`
  return getJson<EvalReport>(`/api/eval/report${query}`, baseUrl)
}

export async function fetchEvalCases(
  options: { passed?: boolean; taskId?: string } = {},
  baseUrl?: string
): Promise<EvalCaseRow[] | null> {
  const params = new URLSearchParams()
  if (options.passed !== undefined) params.set('pass', String(options.passed))
  if (options.taskId !== undefined && options.taskId !== '') params.set('taskId', options.taskId)
  const serialized = params.toString()
  const query = serialized === '' ? '' : `?${serialized}`
  const raw = await getJson<{ cases: EvalCaseRow[] }>(`/api/eval/cases${query}`, baseUrl)
  return raw?.cases ?? null
}

export async function fetchEvalCase(
  id: string,
  taskId?: string,
  baseUrl?: string
): Promise<EvalCaseDetail | null> {
  const query = taskId === undefined ? '' : `?taskId=${encodeURIComponent(taskId)}`
  return getJson<EvalCaseDetail>(`/api/eval/cases/${encodeURIComponent(id)}${query}`, baseUrl)
}

export async function fetchEvalConfig(baseUrl?: string): Promise<EvalConfigState | null> {
  return getJson<EvalConfigState>('/api/eval/config', baseUrl)
}

export function saveEvalConfig(
  params: EvalConfigParams,
  baseUrl?: string
): Promise<EvalWriteResult<EvalConfigVersionRow>> {
  return writeJson('/api/eval/config/draft', 'PUT', { params }, baseUrl)
}

export function rollbackEvalConfig(
  label: string,
  baseUrl?: string
): Promise<EvalWriteResult<EvalConfigVersionRow>> {
  return writeJson('/api/eval/config/rollback', 'POST', { label }, baseUrl)
}

export async function fetchEvalIndexVersions(
  baseUrl?: string
): Promise<EvalIndexVersionRow[] | null> {
  const raw = await getJson<{ versions: EvalIndexVersionRow[] }>(
    '/api/eval/index-versions',
    baseUrl
  )
  return raw?.versions ?? null
}

export function createEvalIndexVersion(
  body: CreateEvalIndexBody,
  baseUrl?: string
): Promise<EvalWriteResult<EvalIndexVersionRow>> {
  return writeJson('/api/eval/index-versions', 'POST', body, baseUrl)
}

export function setEvalIndexCurrent(
  id: string,
  baseUrl?: string
): Promise<EvalWriteResult<EvalIndexVersionRow>> {
  return writeJson(
    `/api/eval/index-versions/${encodeURIComponent(id)}/activate`,
    'POST',
    undefined,
    baseUrl
  )
}

export async function fetchEvalPrompts(baseUrl?: string): Promise<EvalPromptRow[] | null> {
  const raw = await getJson<{ prompts: EvalPromptRow[] }>('/api/eval/prompts', baseUrl)
  return raw?.prompts ?? null
}

export function saveEvalPrompt(
  key: string,
  body: SaveEvalPromptBody,
  baseUrl?: string
): Promise<EvalWriteResult<EvalPromptRow>> {
  return writeJson(`/api/eval/prompts/${encodeURIComponent(key)}`, 'PUT', body, baseUrl)
}

export function rollbackEvalPrompt(
  key: string,
  label: string,
  baseUrl?: string
): Promise<EvalWriteResult<EvalPromptRow>> {
  return writeJson(
    `/api/eval/prompts/${encodeURIComponent(key)}/rollback`,
    'POST',
    { label },
    baseUrl
  )
}

export async function fetchEvalDatasets(
  baseUrl?: string
): Promise<EvalDatasetVersionRow[] | null> {
  const raw = await getJson<{ datasets: EvalDatasetVersionRow[] }>('/api/eval/datasets', baseUrl)
  return raw?.datasets ?? null
}

export function importEvalCases(
  body: ImportEvalCasesBody,
  baseUrl?: string
): Promise<EvalWriteResult<EvalDatasetVersionRow>> {
  return writeJson('/api/eval/datasets/import', 'POST', body, baseUrl)
}

export async function fetchEvalDocs(baseUrl?: string): Promise<EvalDocsResponse | null> {
  return getJson<EvalDocsResponse>('/api/eval/docs', baseUrl)
}

export async function fetchEvalCost(baseUrl?: string): Promise<EvalCostSummary | null> {
  return getJson<EvalCostSummary>('/api/eval/cost', baseUrl)
}

export async function fetchEvalPrices(baseUrl?: string): Promise<EvalPriceRow[] | null> {
  const raw = await getJson<{ prices: EvalPriceRow[] }>('/api/eval/prices', baseUrl)
  return raw?.prices ?? null
}

export function syncEvalPrices(
  baseUrl?: string
): Promise<EvalWriteResult<{ prices: EvalPriceRow[] }>> {
  return writeJson('/api/eval/prices/sync', 'POST', undefined, baseUrl)
}
