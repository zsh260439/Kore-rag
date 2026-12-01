/**
 * 负责：Runs 执行器的公开契约与内部运行上下文类型。
 * 不负责：任何执行逻辑；类型只在执行器与其内部模块之间流转。
 * 被谁调用：rag-run-executor、run-spans、run-projection 与外部调用方（经执行器再导出）。
 */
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
import type { RetrievalService } from '../../retrieval/retrieval.service.js'
import type {
  EvidenceItem,
  FixedRetrievalPlan,
  RetrievalConfig,
  RetrievalOutcome
} from '../../retrieval/retrieval.types.js'
import type { PlanInput } from '../../query/fixed-plan.js'
import type { RunEvent, RunEventWriter } from '../run-event-writer.js'
import type { buildRunPayload } from './run-payload.js'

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

export interface RunContext {
  snapshot: RunSnapshot
  writer: RunEventWriter
  kind: ProcessKind
  started: string
  startedAt: number
  stages: RunSpan[]
  spanSequence: number
}

export interface RunState {
  status: RunStatus
  stopEnum: StopReason | null
  answer: string
  retrieval: RetrievalOutcome | null
  generation: GenerationTrace
  model: string | null
  error: PublicError | null
  deltaSamples: Array<{ at: number; chars: number }>
}

export function emptyGeneration(promptVersionId: string): GenerationTrace {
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
