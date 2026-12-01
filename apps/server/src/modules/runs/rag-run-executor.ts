/**
 * 负责：RAG 唯一执行器的流程编排（固定计划 → 单次检索 → 生成 → 引用 → 终态）。
 * 不负责：契约类型（run-contracts）、阶段 span（run-spans）、错误与流式指标（run-projection）。
 */
import type { RunSnapshot, RunSpan } from '@kore/share-type'
import { API_ERROR, NARRATIVE_VERSION, assertRunOptions, processKindOf } from '@kore/share-type'
import type { FixedRetrievalPlan, RetrievalConfig, RetrievalOutcome } from '../retrieval/retrieval.types.js'
import type { PlanInput } from '../query/fixed-plan.js'
import type { RunEventType } from './run-event-writer.js'
import { RunEventWriter } from './run-event-writer.js'
import { buildGapAnswer, buildRunPayload, mapCitations } from './internal/run-payload.js'
import type { CitationMapping } from './internal/run-payload.js'
import { buildNarrative } from './internal/process-narrative.js'
import {
  emptyGeneration,
  type RagRunDeps,
  type RunContext,
  type RunExecution,
  type RunState
} from './internal/run-contracts.js'
import { beginStage, endStage } from './internal/run-spans.js'
import { buildStreamTrace, toPublicError } from './internal/run-projection.js'

export type {
  AnswerGenerator,
  GenerateInput,
  GenerateResult,
  Planner,
  RagRunDeps,
  RunExecution
} from './internal/run-contracts.js'

/**
 * RAG 唯一执行器：固定计划 → 单次检索 → 证据门禁 → 流式生成 → 引用校验 → 持久化。
 * 不 import Agent/recovery，不根据 gate 结果追加第二轮（架构测试守门）。
 */
export class RagRunExecutor {
  constructor(private readonly deps: RagRunDeps) {}

  async execute(snapshot: RunSnapshot, signal: AbortSignal): Promise<RunExecution> {
    assertRunOptions(snapshot)
    const ctx: RunContext = {
      snapshot,
      writer: new RunEventWriter(snapshot.runId, this.deps.now, this.deps.onEvent),
      kind: processKindOf(snapshot),
      started: this.deps.now(),
      startedAt: this.deps.nowMs(),
      stages: [],
      spanSequence: 0
    }
    const state: RunState = {
      status: 'ok',
      stopEnum: null,
      answer: '',
      retrieval: null,
      generation: emptyGeneration(snapshot.promptVersion),
      model: null,
      error: null,
      deltaSamples: []
    }

    ctx.writer.emit('run.accepted', {
      mode: snapshot.mode,
      think: snapshot.think,
      web: snapshot.web,
      rewrite: snapshot.rewrite,
      configVersion: snapshot.configVersion,
      indexVersions: snapshot.indexVersions,
      promptVersion: snapshot.promptVersion,
      narrativeVersion: snapshot.narrativeVersion
    })

    const activeConfig = this.deps.configProvider
      ? await this.deps.configProvider()
      : this.deps.config
    const { plan, rewritten } = this.prepare(ctx, activeConfig)

    try {
      if (plan.route === 'knowledge' && !signal.aborted) {
        state.retrieval = await this.retrievePhase(ctx, plan, signal)
      }
      if (signal.aborted) {
        state.status = 'stopped'
        state.stopEnum = 'cancelled'
      } else {
        await this.generatePhase(ctx, plan, state, signal)
      }
    } catch (cause) {
      if (signal.aborted) {
        state.status = 'stopped'
        state.stopEnum = 'cancelled'
      } else {
        state.status = 'err'
        state.stopEnum = 'error'
        state.error = toPublicError(cause)
      }
    }

    return this.finish(ctx, plan, rewritten, state)
  }

  private prepare(
    ctx: RunContext,
    config: RetrievalConfig
  ): { plan: FixedRetrievalPlan; rewritten: string | null } {
    const { snapshot, writer } = ctx
    const prepareSpan = this.beginStage(ctx, 'prepare_run', 'runs', { kbIds: snapshot.kbIds })
    this.endStage(ctx, prepareSpan, 'ok', { mode: snapshot.mode, processKind: ctx.kind })

    const rewriteEnabled = snapshot.rewrite && config.queryAnalysisEnabled
    const rewritten = rewriteEnabled ? this.deps.rewrite(snapshot.query) : null
    const rewriteStatus: RunSpan['status'] = rewriteEnabled
      ? rewritten === null
        ? 'skipped'
        : 'ok'
      : 'skipped'
    const rewriteSpan = this.beginStage(ctx, 'rewrite_query', 'query', { enabled: rewriteEnabled })
    this.endStage(ctx, rewriteSpan, rewriteStatus, {
      rewritten,
      reason: rewriteEnabled ? null : 'disabled'
    })

    const plan = this.deps.planner(this.toPlanInput(snapshot, ctx.started, config), rewritten)
    writer.emit('route.decided', {
      planId: plan.planId,
      route: plan.route,
      channels: plan.channels,
      indexVersions: plan.indexVersions
    })

    return { plan, rewritten }
  }

  private async retrievePhase(
    ctx: RunContext,
    plan: FixedRetrievalPlan,
    signal: AbortSignal
  ): Promise<RetrievalOutcome> {
    const span = this.beginStage(ctx, 'hybrid_retrieval', 'retrieval', {
      rrfK: plan.retrieval.rrfK,
      topK: plan.retrieval.finalK
    })

    const outcome = await this.deps.retrieval.retrieve(plan, signal)
    const spanStatus: RunSpan['status'] = outcome.gate.status === 'pass' ? 'ok' : 'degraded'
    this.endStage(ctx, span, spanStatus, {
      candidateCount: outcome.candidateCount,
      recalled: outcome.recalled,
      kept: outcome.kept,
      gate: outcome.gate.status
    })
    ctx.writer.emit('retrieval.completed', {
      attempt: 1,
      candidateCount: outcome.candidateCount,
      recalled: outcome.recalled,
      kept: outcome.kept,
      candidateLimit: outcome.candidateLimit
    })
    ctx.writer.emit('evidence.completed', { ...outcome.gate })

    if (ctx.kind === 'template') {
      this.emitNarrative(ctx, plan, outcome, span.span)
    }

    return outcome
  }

  private async generatePhase(
    ctx: RunContext,
    plan: FixedRetrievalPlan,
    state: RunState,
    signal: AbortSignal
  ): Promise<void> {
    if (state.retrieval !== null && state.retrieval.gate.status === 'blocked') {
      this.emitDelta(ctx, state, buildGapAnswer(state.retrieval.gate, plan.requirements))
      state.stopEnum = 'no_search_hits'
      state.generation = { ...state.generation, stream: buildStreamTrace(state) }
      return
    }

    signal.throwIfAborted()

    const span = this.beginStage(ctx, 'answer_generation', 'generation', {
      grounded: plan.route === 'knowledge'
    })
    const result = await this.deps.generator.generate({
      question: plan.rewrittenQuery ?? plan.query,
      evidence: state.retrieval?.evidence.items ?? [],
      grounded: plan.route === 'knowledge',
      signal,
      onDelta: (text) => this.emitDelta(ctx, state, text)
    })
    const stopped = result.aborted || signal.aborted

    // 仅当 provider 返回真实 reasoning 时透出 reasoning.delta；无真实思考内容不补造事件。
    if (!stopped && result.reasoning) {
      ctx.writer.emit('reasoning.delta', { text: result.reasoning })
    }

    if (stopped) {
      this.endStage(ctx, span, 'skipped', { aborted: true })
      state.status = 'stopped'
      state.stopEnum = 'cancelled'
    } else if (state.answer === '') {
      this.endStage(ctx, span, 'error', { empty: true })
      state.status = 'err'
      state.stopEnum = 'error'
      state.error = {
        code: API_ERROR.emptyModelResponse,
        message: 'provider 返回空回答，已按失败终止本次 run',
        stage: '生成',
        details: null,
        requestId: null,
        spanId: span.span
      }
    } else {
      this.endStage(ctx, span, 'ok', { chunks: result.chunks, genMs: result.genMs })
    }

    state.model = result.model
    state.generation = {
      model: result.model,
      promptVersionId: ctx.snapshot.promptVersion,
      temperature: 0,
      maxTokens: null,
      ttft: state.deltaSamples[0]?.at ?? null,
      genMs: result.genMs,
      usage: result.usage,
      stream: buildStreamTrace(state)
    }
  }

  private emitDelta(ctx: RunContext, state: RunState, text: string): void {
    state.answer += text
    state.deltaSamples.push({ at: this.deps.nowMs() - ctx.startedAt, chars: [...text].length })
    ctx.writer.emit('answer.delta', { text })
  }

  private finish(
    ctx: RunContext,
    plan: FixedRetrievalPlan,
    rewritten: string | null,
    state: RunState
  ): RunExecution {
    const { snapshot, writer } = ctx
    const citationMapping: CitationMapping = mapCitations(state.retrieval?.hits ?? [], state.answer, {
      indexVersions: snapshot.indexVersions,
      documentIds: snapshot.documentIds
    })

    if (state.status !== 'stopped') {
      writer.emit('citations.ready', {
        citations: citationMapping.citations,
        citationErrors: citationMapping.citationErrors
      })
      writer.emit('stream.metrics', { ...state.generation.stream })
    }

    const payload = buildRunPayload({
      snapshot,
      status: state.status,
      started: ctx.started,
      answer: state.answer,
      rewrittenQuery: rewritten,
      stopReason: state.stopEnum,
      plan,
      retrieval: state.retrieval,
      generation: state.generation,
      stages: ctx.stages,
      model: state.model,
      error: state.error,
      citationMapping
    })

    const terminalType: RunEventType =
      state.status === 'ok' ? 'run.completed' : state.status === 'stopped' ? 'run.cancelled' : 'run.failed'
    const terminalFields: Record<string, unknown> = {
      status: state.status,
      stopReason: state.stopEnum,
      savedTextLength: [...state.answer].length,
      // messageId 由 P3 的消息持久化层回填；本期没有消息表，明确置 null 而不是伪造 ID。
      messageId: null,
      partialMessageId: null,
      metrics: payload.trace.executionMetrics,
      error: state.error
    }
    writer.emit(terminalType, terminalFields)

    return { payload, events: writer.events }
  }

  private emitNarrative(
    ctx: RunContext,
    plan: FixedRetrievalPlan,
    retrieval: RetrievalOutcome,
    spanId: string
  ): void {
    const facts = {
      route: plan.route,
      candidateCount: retrieval.candidateCount,
      keptCount: retrieval.kept,
      gate: retrieval.gate.status,
      documentNames: [...new Set(retrieval.evidence.items.map((item) => item.candidate.documentName))],
      query: plan.query
    }
    const narrative = buildNarrative({
      narrativeId: `narrative-${ctx.snapshot.runId}-1`,
      narrativeVersion: ctx.snapshot.narrativeVersion ?? NARRATIVE_VERSION,
      spanId,
      facts
    })

    ctx.writer.emit('process.narrative', {
      narrativeId: narrative.narrativeId,
      narrativeVersion: narrative.narrativeVersion,
      spanId: narrative.spanId,
      kind: narrative.kind,
      text: narrative.text,
      facts: { ...facts }
    })
  }

  private beginStage(
    ctx: RunContext,
    name: string,
    service: string,
    params: Record<string, unknown>
  ): RunSpan {
    return beginStage(ctx, name, service, params, this.deps.nowMs())
  }

  private endStage(ctx: RunContext, span: RunSpan, status: RunSpan['status'], output: Record<string, unknown>): void {
    endStage(ctx, span, status, output, this.deps.nowMs())
  }

  private toPlanInput(snapshot: RunSnapshot, createdAt: string, config: RetrievalConfig): PlanInput {
    return {
      query: snapshot.query,
      kbIds: snapshot.kbIds,
      documentIds: snapshot.documentIds,
      indexVersions: snapshot.indexVersions,
      web: snapshot.web,
      rewrite: snapshot.rewrite,
      config,
      requirements: [],
      createdAt
    }
  }
}
