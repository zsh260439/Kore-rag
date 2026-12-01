/**
 * 负责：执行阶段 span 的创建与收口（含 stage.started / stage.completed 事件）。
 * 不负责：执行流程、结果组装与状态判断。
 * 被谁调用：rag-run-executor。
 */
import type { RunSpan } from '@kore/share-type'
import type { RunContext } from './run-contracts.js'

export function beginStage(
  ctx: RunContext,
  name: string,
  service: string,
  params: Record<string, unknown>,
  nowMs: number
): RunSpan {
  ctx.spanSequence += 1
  const span: RunSpan = {
    name,
    service,
    ms: null,
    start: nowMs - ctx.startedAt,
    status: 'running',
    span: `span-${ctx.snapshot.runId}-${ctx.spanSequence}`,
    params,
    input: {},
    output: {},
    error: null,
    subs: []
  }
  ctx.stages.push(span)
  ctx.writer.emit('stage.started', { name, service, span: span.span, start: span.start })

  return span
}

export function endStage(
  ctx: RunContext,
  span: RunSpan,
  status: RunSpan['status'],
  output: Record<string, unknown>,
  nowMs: number
): void {
  span.status = status
  span.output = output
  span.ms = status === 'skipped' ? 0 : nowMs - ctx.startedAt - (span.start ?? 0)
  ctx.writer.emit('stage.completed', { span: span.span, name: span.name, status, ms: span.ms, output })
}
