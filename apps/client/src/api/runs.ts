import type { QueueSnapshot, RunSummary, RunStatus, SendMessageBody } from '@kore/share-type'
import { resolveBaseUrl } from './chat-transport'
import { getJson } from './http-get'

export interface RunListResult {
  ok: boolean
  runs: RunSummary[]
  /** 服务端返回但不符合 RunSummary 契约、已被隐藏的行数；>0 时页面需显式提示。 */
  dropped: number
}

export interface RunDetailResult {
  ok: boolean
  status: RunStatus | null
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
  const parsed = Array.isArray(raw?.runs) ? raw.runs.map(toRunSummary) : []
  return {
    ok: raw !== null,
    runs: parsed.filter((row): row is RunSummary => row !== null),
    dropped: parsed.filter((row) => row === null).length,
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
    status: RUN_STATUSES.includes(raw?.status as RunStatus) ? (raw?.status as RunStatus) : null,
    payload: asRecord(raw?.payload),
  }
}

const RUN_STATUSES: RunStatus[] = ['run', 'ok', 'err', 'stopped']

/** 外部响应入口的唯一收窄：字段不合契约的行返回 null 并被丢弃，不把脏数据带进页面。 */
function toRunSummary(raw: unknown): RunSummary | null {
  const row = asRecord(raw)
  if (
    row === null ||
    typeof row.runId !== 'string' ||
    typeof row.conversationId !== 'string' ||
    (row.mode !== 'rag' && row.mode !== 'agentic') ||
    typeof row.think !== 'boolean' ||
    (row.processKind !== 'dots' && row.processKind !== 'template' && row.processKind !== 'reasoning') ||
    !RUN_STATUSES.includes(row.status as RunStatus) ||
    typeof row.query !== 'string'
  ) {
    return null
  }
  return {
    runId: row.runId,
    conversationId: row.conversationId,
    mode: row.mode,
    think: row.think,
    processKind: row.processKind,
    status: row.status as RunStatus,
    query: row.query,
    narrativeVersion: typeof row.narrativeVersion === 'string' ? row.narrativeVersion : null,
    startedAt: typeof row.startedAt === 'string' ? row.startedAt : null,
    model: typeof row.model === 'string' ? row.model : null,
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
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
