import type { GateStatus, ProcessKind, RunStatus, StopReason } from './run.js'

export interface TokenUsage {
  input: number | null
  output: number | null
  total: number | null
  source: 'provider' | 'estimated' | 'unknown'
}

export interface PublicError {
  code: string
  message: string
  /** 真实失败阶段展示名；未知为 null，不编造。 */
  stage: string | null
  details: Record<string, unknown> | null
  requestId: string | null
  spanId: string | null
}

export interface RunSpan {
  name: string
  service: string
  ms: number | null
  start: number | null
  status: 'ok' | 'degraded' | 'error' | 'running' | 'skipped'
  span: string
  params: Record<string, unknown>
  input: Record<string, unknown>
  output: Record<string, unknown>
  error: PublicError | null
  subs: RunSpan[]
}

export interface GateResult {
  status: GateStatus
  coverage: number | null
  scopeCoverage: number | null
  factCoverage: number | null
  matchedRequirementIds: string[]
  missingRequirementIds: string[]
  reasonCodes: string[]
}

/** 命中表同时是证据表：引用只能来自这里，且与 run 同 revision/indexVersion。 */
export interface RetrievalHit {
  n: number
  chunkId: string
  documentId: string
  revisionId: string
  indexVersionId: string
  doc: string
  ext: string
  page: number | null
  section: string | null
  text: string
  bm25: number | null
  vec: number | null
  rrf: number
  ce: number | null
  kept: boolean
  drop: 'low_score' | 'budget' | null
  matchedBy: string[]
}

export interface Citation {
  n: number
  chunkId: string
  documentId: string
  revisionId: string
  indexVersionId: string
  page: number | null
  section: string | null
  text: string
  /** 命中片段所属文档名；无真实文档名来源时为 null，不编造。 */
  documentName?: string | null
  /** 检索分数（真实路径取 BM25 分数）；无分数来源时为 null，不编造。 */
  score?: number | null
}

export interface QueryTrace {
  raw: string
  normalized: string
  rewritten: string | null
  scope: { knowledgeBaseIds: string[]; documentIds: string[] }
  capabilities: { mode: 'rag' | 'agentic'; think: boolean; web: boolean; rewrite: boolean }
  analysis: null
}

export interface RetrievalAttempt {
  attempt: number
  channel: 'knowledge' | 'web'
  plan: Record<string, unknown>
  planDiff: Record<string, unknown>
  toolCalls: unknown[]
  candidateCount: number
  recalled: number
  kept: number
  gate: GateResult
  ms: number | null
  status: RunSpan['status']
}

export interface DropCounts {
  low_score: number
  duplicate: number
  budget: number
}

export interface RetrievalTrace {
  attempts: RetrievalAttempt[]
  stopReason: StopReason | null
  topK: number
  /** 实际执行检索时的 SQL LIMIT；direct 未执行为 null。 */
  candidateLimit: number | null
  candidateMultiplier: number
  bm25Weight: number
  vectorWeight: number
  rrfK: number
  /** direct 未执行检索为 null；已执行但空召回保留真实 0。 */
  candidateCount: number | null
  recalled: number | null
  kept: number | null
  drops: DropCounts | null
}

export interface GenerationTrace {
  model: string | null
  promptVersionId: string
  temperature: number
  maxTokens: number | null
  ttft: number | null
  genMs: number | null
  usage: TokenUsage
  stream: {
    chunks: number
    batches: number | null
    chars: number
    ms: number | null
    rate: number | null
    peak: number | null
  }
}

export interface ExecutionMetrics {
  retrievalAttempts: number
  agentToolCalls: number
  selfCheckCount: number
  reasoningEventCount: number
  reasoningMs: number | null
}

export interface RunTrace {
  id: string
  status: RunStatus
  started: string
  user: string
  ws: string
  mode: 'rag' | 'agentic'
  think: boolean
  processKind: ProcessKind
  narrativeVersion: string | null
  model: string | null
  q: string
  rewritten: string | null
  stopEnum: StopReason | null
  ans: string
  tin: number | null
  tout: number | null
  ttft: number | null
  candidateCount: number | null
  recalled: number | null
  kept: number | null
  cites: number
  citedEvidenceCount: number
  citedDocumentCount: number
  gate: GateResult
  drops: DropCounts | null
  executionMetrics: ExecutionMetrics
}

/** RAG 的 agentic 恒为 null；Agentic 阶段才填充真实轨迹。 */
export interface RunPayload {
  mode: 'rag' | 'agentic'
  think: boolean
  processKind: ProcessKind
  narrativeVersion: string | null
  trace: RunTrace
  query: QueryTrace
  retrieval: RetrievalTrace
  generation: GenerationTrace
  stages: RunSpan[]
  hits: RetrievalHit[]
  citations: Citation[]
  citationErrors: string[]
  agentic: null
  error: PublicError | null
}
