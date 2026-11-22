import type {
  GenerationTrace,
  PublicError,
  RunSnapshot,
  RunSpan,
  RunStatus,
  StopReason,
  TokenUsage
} from '@kore/share-type'
import { assertRunOptions, processKindOf } from '@kore/share-type'
import type { RetrievalService } from '../retrieval/retrieval.service.js'
import type { EvidenceItem, FixedRetrievalPlan, RetrievalConfig, RetrievalOutcome } from '../retrieval/retrieval.types.js'
import type { PlanInput } from '../query/fixed-plan.js'
import type { RunEvent, RunEventType } from './run-event-writer.js'
import { RunEventWriter } from './run-event-writer.js'
import { buildGapAnswer, buildRunPayload, mapCitations } from './run-payload.js'
import { buildNarrative } from './process-narrative.js'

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
  now: () => string
  nowMs: () => number
}

export interface RunExecution {
  payload: ReturnType<typeof buildRunPayload>
  events: RunEvent[]
}

const EMPTY_GENERATION: GenerationTrace = {
  model: null,
  promptVersionId: '',
  temperature: 0,
  maxTokens: null,
  ttft: null,
  genMs: null,
  usage: { input: null, output: null, total: null, source: 'unknown' },
  stream: { chunks: 0, batches: null, chars: 0, ms: null, rate: null, peak: null }
}

/**
 * RAG 唯一执行器：固定计划 → 单次检索 → 证据门禁 → 流式生成 → 引用校验 → 持久化。
 * 不 import Agent/recovery，不根据 gate 结果追加第二轮（架构测试守门）。
 */
export class RagRunExecutor {
  constructor(private readonly deps: RagRunDeps) {}

  async execute(snapshot: RunSnapshot, signal: AbortSignal): Promise<RunExecution> {
    assertRunOptions(snapshot)
    const writer = new RunEventWriter(snapshot.runId, this.deps.now)
    const kind = processKindOf(snapshot)
    const started = this.deps.now()
    const startedAt = this.deps.nowMs()
    const stages: RunSpan[] = []
    let spanSequence = 0

    const recordStage = (
      name: string,
      service: string,
      status: RunSpan['status'],
      output: Record<string, unknown>,
      params: Record<string, unknown> = {}
    ): RunSpan => {
      spanSequence += 1
      const span: RunSpan = {
        name,
        service,
        ms: this.deps.nowMs() - startedAt,
        start: this.deps.nowMs() - startedAt,
        status,
        span: `span-${snapshot.runId}-${spanSequence}`,
        params,
        input: {},
        output,
        error: null,
        subs: []
      }
      stages.push(span)

      return span
    }

    writer.emit('run.accepted', {
      mode: snapshot.mode,
      think: snapshot.think,
      web: snapshot.web,
      rewrite: snapshot.rewrite,
      configVersion: snapshot.configVersion,
      indexVersions: snapshot.indexVersions,
      promptVersion: snapshot.promptVersion,
      narrativeVersion: snapshot.narrativeVersion
    })

    writer.emit('stage.started', { name: 'prepare_run' })
    const prepareSpan = recordStage('prepare_run', 'runs', 'ok', { mode: snapshot.mode, processKind: kind }, {
      kbIds: snapshot.kbIds
    })
    writer.emit('stage.completed', {
      span: prepareSpan.span,
      name: prepareSpan.name,
      status: prepareSpan.status,
      ms: prepareSpan.ms
    })

    let rewritten: string | null = null
    if (snapshot.rewrite) {
      rewritten = this.deps.rewrite(snapshot.query)
    }
    const rewriteSpan = recordStage(
      'rewrite_query',
      'query',
      snapshot.rewrite ? (rewritten === null ? 'skipped' : 'ok') : 'skipped',
      { rewritten },
      { enabled: snapshot.rewrite }
    )
    writer.emit('stage.completed', {
      span: rewriteSpan.span,
      name: rewriteSpan.name,
      status: rewriteSpan.status,
      ms: rewriteSpan.ms
    })

    const plan = this.deps.planner(this.toPlanInput(snapshot, started), rewritten)
    writer.emit('route.decided', {
      planId: plan.planId,
      route: plan.route,
      channels: plan.channels,
      indexVersions: plan.indexVersions
    })

    let retrieval: RetrievalOutcome | null = null
    let status: RunStatus = 'ok'
    let stopEnum: StopReason | null = null
    let answer = ''
    let generation: GenerationTrace = { ...EMPTY_GENERATION, promptVersionId: snapshot.promptVersion }
    let model: string | null = null
    let error: PublicError | null = null

    if (signal.aborted) {
      status = 'stopped'
      stopEnum = 'cancelled'
    } else if (plan.route === 'knowledge') {
      writer.emit('stage.started', { name: 'hybrid_retrieval' })
      retrieval = await this.deps.retrieval.retrieve(plan, signal)
      const retrievalSpan = recordStage(
        'hybrid_retrieval',
        'retrieval',
        'ok',
        {
          candidateCount: retrieval.candidateCount,
          recalled: retrieval.recalled,
          kept: retrieval.kept,
          gate: retrieval.gate.status
        },
        { rrfK: plan.retrieval.rrfK, topK: plan.retrieval.finalK }
      )
      writer.emit('stage.completed', {
        span: retrievalSpan.span,
        name: retrievalSpan.name,
        status: retrievalSpan.status,
        ms: retrievalSpan.ms
      })
      writer.emit('retrieval.completed', {
        attempt: 1,
        candidateCount: retrieval.candidateCount,
        recalled: retrieval.recalled,
        kept: retrieval.kept
      })
      writer.emit('evidence.completed', { ...retrieval.gate })

      if (kind === 'template') {
        this.emitNarrative(writer, snapshot, plan, retrieval, retrievalSpan.span)
      }
    }

    if (status === 'ok' && retrieval !== null && retrieval.gate.status === 'blocked') {
      answer = buildGapAnswer(retrieval.gate, plan.requirements)
      stopEnum = 'no_search_hits'
      generation = {
        ...EMPTY_GENERATION,
        promptVersionId: snapshot.promptVersion,
        stream: { ...EMPTY_GENERATION.stream, chars: [...answer].length }
      }
      writer.emit('answer.delta', { text: answer })
    } else if (status === 'ok') {
      const generated = await this.generate(snapshot, plan, retrieval, signal, writer, (text) => {
        answer += text
      })

      answer = generated.answer
      model = generated.model
      generation = generated.trace
      status = generated.status
      stopEnum = generated.stopEnum
      error = generated.error
    }

    const { citations, citationErrors } = mapCitations(retrieval?.hits ?? [], answer)
    writer.emit('citations.ready', { citations, citationErrors })
    writer.emit('stream.metrics', { ...generation.stream })

    const payload = buildRunPayload({
      snapshot,
      status,
      started,
      answer,
      rewrittenQuery: rewritten,
      stopReason: stopEnum,
      plan,
      retrieval,
      generation,
      stages,
      model,
      error
    })

    const terminalType: RunEventType =
      status === 'ok' ? 'run.completed' : status === 'stopped' ? 'run.cancelled' : 'run.failed'
    writer.emit(terminalType, {
      status,
      stopReason: stopEnum,
      savedTextLength: [...answer].length,
      error
    })

    return { payload, events: writer.events }
  }

  private toPlanInput(snapshot: RunSnapshot, createdAt: string): PlanInput {
    return {
      query: snapshot.query,
      kbIds: snapshot.kbIds,
      documentIds: snapshot.documentIds,
      indexVersions: snapshot.indexVersions,
      web: snapshot.web,
      rewrite: snapshot.rewrite,
      config: this.deps.config,
      requirements: [],
      createdAt
    }
  }

  private emitNarrative(
    writer: RunEventWriter,
    snapshot: RunSnapshot,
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
      narrativeId: `narrative-${snapshot.runId}-1`,
      narrativeVersion: snapshot.narrativeVersion ?? 'narrative-v1',
      spanId,
      facts
    })

    writer.emit('process.narrative', {
      narrativeId: narrative.narrativeId,
      narrativeVersion: narrative.narrativeVersion,
      spanId: narrative.spanId,
      kind: narrative.kind,
      text: narrative.text,
      facts: { ...facts }
    })
  }

  private async generate(
    snapshot: RunSnapshot,
    plan: FixedRetrievalPlan,
    retrieval: RetrievalOutcome | null,
    signal: AbortSignal,
    writer: RunEventWriter,
    accumulate: (text: string) => void
  ): Promise<{
    answer: string
    model: string | null
    trace: GenerationTrace
    status: RunStatus
    stopEnum: StopReason | null
    error: PublicError | null
  }> {
    try {
      const result = await this.deps.generator.generate({
        question: plan.rewrittenQuery ?? plan.query,
        evidence: retrieval?.evidence.items ?? [],
        grounded: plan.route === 'knowledge',
        signal,
        onDelta: (text) => {
          accumulate(text)
          writer.emit('answer.delta', { text })
        }
      })
      const stopped = result.aborted || signal.aborted

      return {
        answer: result.text,
        model: result.model,
        trace: {
          model: result.model,
          promptVersionId: snapshot.promptVersion,
          temperature: 0,
          maxTokens: null,
          ttft: result.ttftMs,
          genMs: result.genMs,
          usage: result.usage,
          stream: {
            chunks: result.chunks,
            batches: null,
            chars: [...result.text].length,
            ms: result.genMs,
            rate: null,
            peak: null
          }
        },
        status: stopped ? 'stopped' : 'ok',
        stopEnum: stopped ? 'cancelled' : null,
        error: null
      }
    } catch (cause) {
      return {
        answer: '',
        model: null,
        trace: { ...EMPTY_GENERATION, promptVersionId: snapshot.promptVersion },
        status: 'err',
        stopEnum: 'error',
        error: {
          code: 'PROVIDER_ERROR',
          message: cause instanceof Error ? cause.message : 'provider 调用失败',
          details: null,
          requestId: null,
          spanId: null
        }
      }
    }
  }
}
