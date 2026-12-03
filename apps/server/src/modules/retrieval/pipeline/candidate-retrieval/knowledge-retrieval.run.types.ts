/**
 * 负责：检索主流程的执行结果类型，是 plan-rules 等纯函数共享的契约。
 * 不负责：任何计算逻辑，也不做 Nest 注入。
 */

import type {
  KnowledgeAgentProgressEvent,
  KnowledgeAgentTrace,
  KnowledgeBaseRuntimeConfig,
  KnowledgeIntentAgentQueryPlan,
  KnowledgeIntentAgentTrace,
  KnowledgeSearchHit
} from '../contracts.js'
import type {
  KnowledgeQueryPlan,
  KnowledgeQueryRetrievalHints
} from '../query-understanding/knowledge-query-plan.types.js'
import type { KnowledgeRetrievalCandidate } from './knowledge-retrieval.types.js'

// ===== 1. 调用入参 =====

/** Agent 补证据驱动器的入参。 */
export type AgentDriverInput = {
  query: string
  knowledgeBaseId: string | undefined
  plan: KnowledgeQueryPlan
  firstResult: {
    hits: KnowledgeSearchHit[]
    candidateHits: KnowledgeSearchHit[]
    gateStatus: 'pass' | 'degraded' | 'blocked'
  }
  onProgress?: (event: KnowledgeAgentProgressEvent) => void
}

/** Agent 补证据驱动器的返回值。 */
export type AgentDriverResult = {
  hits: KnowledgeSearchHit[]
  gateStatus: 'pass' | 'degraded' | 'blocked'
  trace: KnowledgeAgentTrace
  elapsedMs: number
}

/** retrieveKnowledge 的调用选项；字段与原内联签名逐字一致。 */
export type RetrieveKnowledgeOptions = {
  /**
   * 前端「查询改写」开关：显式传 false 时，恢复通道不再做改写。
   * 首轮的字段/任务提取不受影响——那不是改写，是必需的结构化解析。
   */
  allowRewrite?: boolean
  runtimeConfig: KnowledgeBaseRuntimeConfig
  retrievalHints?: string[]
  intentAgentTrace?: KnowledgeIntentAgentTrace
  intentAgentQueryPlan?: KnowledgeIntentAgentQueryPlan
  /** MCP/Agent 补证据使用纯检索时跳过新的 query analysis。 */
  skipQueryAnalysis?: boolean
  /** MCP/Agent 补证据不递归进入 rewrite、RRF 或再次补证。 */
  skipRecovery?: boolean
  /** 仅在常规检索最终为 0 命中时执行一次补证。 */
  agentProgress?: (event: KnowledgeAgentProgressEvent) => void
  agentDriver?: (input: AgentDriverInput) => Promise<AgentDriverResult>
}

// ===== 2. 执行结果 =====

/** 一次召回执行（基础召回或二段 RRF）的完整结果。 */
export type RetrievalExecutionResult = {
  hints: KnowledgeQueryRetrievalHints
  bm25Candidates: KnowledgeRetrievalCandidate[]
  vectorCandidates: KnowledgeRetrievalCandidate[]
  /** 融合、重排后的完整候选；命中表与未入选证据都从这里还原。 */
  candidateHits?: KnowledgeSearchHit[]
  /** 参考/标准类独立召回结果；参与 RRF，但不混入 BM25 原始通道统计。 */
  referenceCandidates?: KnowledgeRetrievalCandidate[]
  hits: KnowledgeSearchHit[]
  effectiveTopK: number
  candidateLimit: number
  ceCandidateCount: number
  candidateDocumentNames: string[]
  ceRerankMs: number
  secondLevelRrfApplied: boolean
  secondLevelRrfQueries: string[]
  scopeCoverage: number
  factCoverage: number
  evidenceExpansionApplied: boolean
  evidenceGateStatus: 'pass' | 'degraded' | 'blocked'
}

/** 查询域：二段 RRF 中的一条独立检索 query。 */
export type QueryRecallDomain = {
  label: string
  bm25Query: string
  vectorQuery: string
}

/** 单查询域的召回结果。 */
export type QueryRecallResult = {
  domain: QueryRecallDomain
  bm25Candidates: KnowledgeRetrievalCandidate[]
  vectorCandidates: KnowledgeRetrievalCandidate[]
  hits: KnowledgeSearchHit[]
}

// ===== 3. 运行态 =====

/** 主流程在阶段之间传递的可变运行态。 */
export type RetrievalRun = {
  knowledgeBaseId: string | undefined
  query: string
  topK: number
  options: RetrieveKnowledgeOptions
  plan: KnowledgeQueryPlan
  result: RetrievalExecutionResult
  intentAgentQueryPlan?: KnowledgeIntentAgentQueryPlan
  isGeneralIntentRoute: boolean
  queryAnalysisMs: number
  ceMs: number
  /** 恢复阶段已经跑过的检索次数：用来避免「同一份 plan 再检索一次」。 */
  recoveryRetrievalCount: number
  agentTrace?: KnowledgeAgentTrace
  /** 二段 RRF 入口；由主 service 注入，保证单测可替换这一步。 */
  retrieveSecondLevel: (
    plan: KnowledgeQueryPlan,
    hints: KnowledgeQueryRetrievalHints
  ) => Promise<RetrievalExecutionResult>
}
