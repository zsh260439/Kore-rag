import type { RunSnapshot } from '@kore/share-type'
import type { RetrievalService } from '../retrieval/retrieval.service.js'
import type { EvidenceItem, FixedRetrievalPlan, RetrievalConfig } from '../retrieval/retrieval.types.js'
import type { PlanInput } from '../query/fixed-plan.js'
import type { GenerationTrace, TokenUsage } from '@kore/share-type'
import type { RunEvent } from './run-event-writer.js'
import { buildRunPayload } from './run-payload.js'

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

const EMPTY_USAGE: TokenUsage = { input: null, output: null, total: null, source: 'unknown' }

export const EMPTY_GENERATION: GenerationTrace = {
  model: null,
  promptVersionId: '',
  temperature: 0,
  maxTokens: null,
  ttft: null,
  genMs: null,
  usage: EMPTY_USAGE,
  stream: { chunks: 0, batches: null, chars: 0, ms: null, rate: null, peak: null }
}

export class RagRunExecutor {
  constructor(private readonly deps: RagRunDeps) {}

  // RED STUB：未执行任何阶段，直接返回空终态。
  async execute(snapshot: RunSnapshot, _signal: AbortSignal): Promise<RunExecution> {
    const payload = buildRunPayload({
      snapshot,
      status: 'ok',
      started: this.deps.now(),
      answer: '',
      rewrittenQuery: null,
      stopReason: null,
      plan: null,
      retrieval: null,
      generation: { ...EMPTY_GENERATION, promptVersionId: snapshot.promptVersion },
      stages: [],
      model: null,
      error: null
    })

    return { payload, events: [] }
  }
}
