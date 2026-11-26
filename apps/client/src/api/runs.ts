import type { RunSummary } from '@kore/share-type'
import { getJson } from './http-get'

export interface RunListResult {
  ok: boolean
  runs: RunSummary[]
}

export interface RunDetailResult {
  ok: boolean
  status: string | null
  payload: Record<string, unknown> | null
}

/** GET /api/runs：链路追踪索引，真实 run 摘要列表。 */
export async function fetchRuns(baseUrl?: string): Promise<RunListResult> {
  const raw = await getJson<{ runs?: unknown }>('/api/runs', baseUrl)
  return {
    ok: raw !== null,
    runs: Array.isArray(raw?.runs) ? (raw.runs as RunSummary[]) : [],
  }
}

/** GET /api/runs/:runId：单 run 状态与 payload（含 trace/error）。 */
export async function fetchRunDetail(runId: string, baseUrl?: string): Promise<RunDetailResult> {
  const raw = await getJson<{ status?: unknown; payload?: unknown }>(
    `/api/runs/${encodeURIComponent(runId)}`,
    baseUrl,
  )
  return {
    ok: raw !== null,
    status: typeof raw?.status === 'string' ? raw.status : null,
    payload: (raw?.payload as Record<string, unknown>) ?? null,
  }
}
