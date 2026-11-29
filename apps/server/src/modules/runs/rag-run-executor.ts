import type {
  GenerationTrace,
  ProcessKind,
  PublicError,
  RunSnapshot,
  RunSpan,
  RunStatus,
  StopReason,
  TokenUsage
} from '@kore/share-type'
import { API_ERROR, NARRATIVE_VERSION, assertRunOptions, processKindOf } from '@kore/share-type'
import { RetrievalScopeError } from '../retrieval/retrieval.service.js'
import type { RetrievalService } from '../retrieval/retrieval.service.js'
import type { EvidenceItem, FixedRetrievalPlan, RetrievalConfig, RetrievalOutcome } from '../retrieval/retrieval.types.js'
import type { PlanInput } from '../query/fixed-plan.js'
import type { RunEvent, RunEventType } from './run-event-writer.js'
import { RunEventWriter } from './run-event-writer.js'
import { buildGapAnswer, buildRunPayload, mapCitations } from './internal/run-payload.js'
import type { CitationMapping } from './internal/run-payload.js'
import { buildNarrative } from './internal/process-narrative.js'

export interface GenerateInput {
  question: string
  evidence: EvidenceItem[]
  grounded: boolean
  signal: AbortSignal
  onDelta: (text: string) => void
}

export interface GenerateResult {
  text: string
  model: string
  usage: TokenUsage
  ttftMs: number | null
  chunks: number
  genMs: number | null
  aborted: boolean
  /** provider 真实返回的思考内容；无真实 reasoning 时省略，禁止模板补造。 */
  reasoning?: string
}

export interface AnswerGenerator {
  generate(input: GenerateInput): Promise<GenerateResult>
}

export type Planner = (input: PlanInput, rewrittenQuery: string | null) => FixedRetrievalPlan

export interface RagRunDeps {
  retrieval: RetrievalService
  generator: AnswerGenerator
  planner: Planner
  rewrite: (query: string) => string | null
  config: RetrievalConfig
  /** 每次 run 读取当前发布配置；缺省用装配时的 config。 */
  configProvider?: () => Promise<RetrievalConfig>
  now: () => string
  nowMs: () => number
  /** 事件挂点：writer.emit 即逐条回调（live 广播 / 持久化），不在终态批量回灌。 */
  onEvent?: (event: RunEvent) => void
}

export interface RunExecution {
  payload: ReturnType<typeof buildRunPayload>
  events: RunEvent[]
}

interface RunContext {
  snapshot: RunSnapshot
  writer: RunEventWriter
  kind: ProcessKind
  started: string
  startedAt: number
  stages: RunSpan[]
  spanSequence: number
}

interface RunState {
  status: RunStatus
  stopEnum: StopReason | null
  answer: string
  retrieval: RetrievalOutcome | null
  generation: GenerationTrace
  model: string | null
  error: PublicError | null
  deltaSamples: Array<{ at: number; chars: number }>
}

function emptyGeneration(promptVersionId: string): GenerationTrace {
  return {
    model: null,
    promptVersionId,
    temperature: 0,
    maxTokens: null,
    ttft: null,
    genMs: null,
    usage: { input: null, output: null, total: null, source: 'unknown' },
    stream: { chunks: 0, batches: null, chars: 0, ms: null, rate: null, peak: null }
  }
}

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
    ctx.spanSequence += 1
    const span: RunSpan = {
      name,
      service,
      ms: null,
      start: this.deps.nowMs() - ctx.startedAt,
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

  private endStage(ctx: RunContext, span: RunSpan, status: RunSpan['status'], output: Record<string, unknown>): void {
    span.status = status
    span.output = output
    span.ms = status === 'skipped' ? 0 : this.deps.nowMs() - ctx.startedAt - (span.start ?? 0)
    ctx.writer.emit('stage.completed', { span: span.span, name: span.name, status, ms: span.ms, output })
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

function toPublicError(cause: unknown): PublicError {
  if (cause instanceof RetrievalScopeError) {
    return { code: cause.code, message: cause.message, stage: '检索', details: null, requestId: null, spanId: null }
  }

  return {
    code: API_ERROR.providerError,
    message: cause instanceof Error ? cause.message : '执行失败',
    stage: null,
    details: null,
    requestId: null,
    spanId: null
  }
}

/** 流式指标：ttft 取首个 delta 相对 run 起点；ms 取首末 delta 间隔；rate/peak 由真实字符与时间窗计算。 */
function buildStreamTrace(state: RunState): GenerationTrace['stream'] {
  const chars = [...state.answer].length
  const samples = state.deltaSamples
  const first = samples[0]?.at ?? null
  const last = samples.at(-1)?.at ?? null
  const ms = first !== null && last !== null ? last - first : null

  return {
    chunks: samples.length,
    batches: null,
    chars,
    ms,
    rate: ms !== null && ms > 0 ? Number((chars / (ms / 1000)).toFixed(2)) : null,
    peak: computePeak(samples)
  }
}

function computePeak(samples: Array<{ at: number; chars: number }>): number | null {
  if (samples.length === 0) return null

  let peak = 0
  for (const [index, sample] of samples.entries()) {
    let windowChars = 0
    for (const later of samples.slice(index)) {
      if (later.at - sample.at > 1000) break
      windowChars += later.chars
    }
    peak = Math.max(peak, windowChars)
  }

  return peak
}
