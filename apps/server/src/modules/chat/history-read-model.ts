import { processKindOf } from '@kore/share-type'
import type {
  ConversationMessage,
  ConversationSummary,
  RunSummary
} from '@kore/share-type'
import type { TrackedRun } from '../runs/run-tracker.js'

const TITLE_MAX_CHARS = 40

/** 会话标题由首条用户 query 截断；无持久化标题来源，不补造。 */
function truncateTitle(query: string): string {
  const trimmed = query.trim()
  return trimmed.length <= TITLE_MAX_CHARS ? trimmed : `${trimmed.slice(0, TITLE_MAX_CHARS)}…`
}

/** 首事件时间优先；运行中尚无事件时回退 payload.trace.started，都没有则 null。 */
function startedAt(run: TrackedRun): string | null {
  const first = run.events[0]
  return first?.occurredAt ?? run.payload?.trace.started ?? null
}

function sortByTime(runs: TrackedRun[]): TrackedRun[] {
  return [...runs].sort((left, right) => (startedAt(left) ?? '').localeCompare(startedAt(right) ?? ''))
}

/** run 列表摘要：链路追踪面板索引；明细走 GET /runs/:id。 */
export function summarizeRuns(runs: TrackedRun[]): RunSummary[] {
  return sortByTime(runs).map((run) => ({
    runId: run.runId,
    conversationId: run.conversationId,
    mode: run.snapshot.mode,
    think: run.snapshot.think,
    processKind: processKindOf(run.snapshot),
    status: run.status,
    query: run.snapshot.query,
    narrativeVersion: run.snapshot.narrativeVersion,
    startedAt: startedAt(run),
    model: run.payload?.trace.model ?? null
  }))
}

/** 按 conversationId 分组的会话摘要；updatedAt 取组内最后一条 run 时间。 */
export function summarizeConversations(runs: TrackedRun[]): ConversationSummary[] {
  const groups = new Map<string, TrackedRun[]>()
  for (const run of sortByTime(runs)) {
    const group = groups.get(run.conversationId)
    if (group === undefined) groups.set(run.conversationId, [run])
    else group.push(run)
  }

  const summaries: ConversationSummary[] = []
  for (const [conversationId, group] of groups) {
    const first = group[0]
    const last = group[group.length - 1]
    summaries.push({
      conversationId,
      title: truncateTitle(first.snapshot.query),
      mode: first.snapshot.mode,
      think: first.snapshot.think,
      processKind: processKindOf(first.snapshot),
      lastStatus: last.status,
      runCount: group.length,
      messageCount: group.length * 2,
      startedAt: startedAt(first),
      updatedAt: startedAt(last)
    })
  }

  return summaries.sort((left, right) => (right.updatedAt ?? '').localeCompare(left.updatedAt ?? ''))
}

/** 会话消息配对：每个 run 派生一条 user + 一条 assistant；无该会话返回 null。 */
export function listConversationMessages(
  runs: TrackedRun[],
  conversationId: string
): ConversationMessage[] | null {
  const group = sortByTime(runs).filter((run) => run.conversationId === conversationId)
  if (group.length === 0) return null

  const messages: ConversationMessage[] = []
  for (const run of group) {
    messages.push({
      id: `${run.runId}-u`,
      role: 'user',
      conversationId,
      runId: run.runId,
      clientMessageId: run.snapshot.clientMessageId,
      mode: run.snapshot.mode,
      think: run.snapshot.think,
      processKind: processKindOf(run.snapshot),
      text: run.snapshot.query,
      status: run.status,
      narrativeVersion: run.snapshot.narrativeVersion,
      createdAt: startedAt(run),
      error: null
    })
    messages.push({
      id: `${run.runId}-a`,
      role: 'assistant',
      conversationId,
      runId: run.runId,
      clientMessageId: run.snapshot.clientMessageId,
      mode: run.snapshot.mode,
      think: run.snapshot.think,
      processKind: processKindOf(run.snapshot),
      text: run.payload?.trace.ans ?? '',
      status: run.status,
      narrativeVersion: run.snapshot.narrativeVersion,
      createdAt: startedAt(run),
      error: run.payload?.error ?? null
    })
  }
  return messages
}
