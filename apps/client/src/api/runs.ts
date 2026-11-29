import type { QueueSnapshot, RunSummary, SendMessageBody } from '@kore/share-type'
import { resolveBaseUrl } from './chat-transport'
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

export interface RerunResult {
  ok: boolean
  runId: string | null
  message: string | null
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

/**
 * 重跑：沿用原会话与问题重新发起一次运行，走与对话页相同的发送契约。
 * 服务端 201 返回 snapshot、202 返回排队快照，两者都带真实 runId。
 */
export async function rerunRun(
  row: Pick<RunSummary, 'conversationId' | 'query' | 'mode' | 'think'>,
  baseUrl?: string,
): Promise<RerunResult> {
  const body: SendMessageBody = {
    clientMessageId: crypto.randomUUID(),
    query: row.query,
    mode: row.mode,
    think: row.think,
    web: false,
    rewrite: false,
    kbIds: [],
    documentIds: [],
    attachments: [],
    clientConfigVersion: 0,
  }
  const response = await fetch(
    `${resolveBaseUrl(baseUrl)}/api/conversations/${encodeURIComponent(row.conversationId)}/messages`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  )
  const raw = (await response.json()) as {
    ok?: unknown
    message?: unknown
    snapshot?: { runId?: unknown }
    runId?: unknown
  }
  const snapshot = raw.snapshot as QueueSnapshot | undefined
  const runId = snapshot?.runId ?? (typeof raw.runId === 'string' ? raw.runId : null)
  return {
    ok: response.ok && runId !== null,
    runId,
    message: typeof raw.message === 'string' ? raw.message : null,
  }
}
