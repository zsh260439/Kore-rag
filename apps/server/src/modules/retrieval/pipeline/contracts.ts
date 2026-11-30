/**
 * 负责：pipeline 内部消费的共享契约——命中结构、分数明细、召回来源、Agent 追踪、KB 运行配置。
 * 不负责：任何运行逻辑。
 *
 * 为什么单独放这里：基准项目这些类型来自 share-type，而当前项目的 `@kore/share-type`
 * 的 KnowledgeSearchHit 只有 chunkId/documentId/documentName/section/page/content/bm25Score，
 * 与基准（带 scoreDetail/matchedBy/primaryTitle 等）冲突。按「不自行合并 share-type 冲突」
 * 的约束，pipeline 自持一份与基准逐字一致的契约，由外部在边界处适配。
 * KnowledgeIntentAgentQueryPlan 逐字复制自基准 agent.ts，仅做本地收口。
 */

/** 命中来源通道。 */
export type KnowledgeRetrievalSource = 'bm25' | 'vector' | 'context_expansion'

/** 召回分数明细。 */
export interface KnowledgeSearchScoreDetail {
  matchedBy: KnowledgeRetrievalSource[]
  bm25Score: number | null
  vectorScore: number | null
  fusedScore: number
  ceScore?: number
  evidenceScore?: number
  matchedEvidenceTerms?: string[]
  matchedNumericTerms?: string[]
  documentRole?: string
}

/** 检索命中。 */
export interface KnowledgeSearchHit {
  chunkId: string
  documentId: string
  documentName: string
  content: string
  score: number
  scoreDetail?: KnowledgeSearchScoreDetail
  sequence?: number | null
  sectionPath?: string | null
  primaryTitle?: string | null
}

/** KB 召回运行配置（与基准 share-type KnowledgeBaseRetrievalRuntimeConfig 同形）。 */
export interface KnowledgeBaseRetrievalRuntimeConfig {
  previewTopK: number
  workspaceTopK: number
  candidateMultiplier: number
  minCandidateLimit: number
  maxCandidateLimit: number
  bm25Weight: number
  vectorWeight: number
  queryAnalysisEnabled: boolean
  queryAnalysisTemperature: number
}

/** KB 运行配置（与基准 share-type KnowledgeBaseRuntimeConfig 同形）。 */
export interface KnowledgeBaseRuntimeConfig {
  retrieval: KnowledgeBaseRetrievalRuntimeConfig
  answer: { temperature: number }
}

/** 意图 agent 给出的结构化查询计划（逐字复制自基准 agent.ts）。 */
export interface KnowledgeIntentAgentQueryPlan {
  routeType: 'deterministic' | 'open' | 'general'
  deterministicScore: number
  openScore: number
  task:
    | 'fact_lookup'
    | 'comparison'
    | 'summary'
    | 'procedure'
    | 'boundary_decision'
    | 'open_exploration'
    | 'general'
  identifiers: string[]
  requestedFields: string[]
  requiredTerms: string[]
  optionalTerms: string[]
  searchPhrases: string[]
  semanticQueries: string[]
  excludedTerms: string[]
  assertionValue: {
    key: string
    value: string
  } | null
  intentReason: string
}

/** Agent 补证据停止原因（逐字复制自基准 agent.ts）。 */
export type KnowledgeAgentStopReason =
  | 'sufficient_evidence'
  | 'no_tool_call'
  | 'duplicate_action'
  | 'max_attempts'
  | 'no_search_hits'
  | 'error'

/** Agent 补证据进度阶段（逐字复制自基准 agent.ts）。 */
export type KnowledgeAgentProgressPhase =
  | 'started'
  | 'planning'
  | 'tool_started'
  | 'tool_completed'
  | 'completed'
  | 'stopped'

/** Agent 补证据进度事件（逐字复制自基准 agent.ts）。 */
export interface KnowledgeAgentProgressEvent {
  phase: KnowledgeAgentProgressPhase
  attempt: number
  toolName?: 'knowledge_search' | 'candidate_filter' | 'tavily-search' | 'tavily-extract'
  hitCount?: number
  gateStatus?: 'pass' | 'degraded' | 'blocked'
  message: string
  decision?: 'search' | 'stop'
  decisionReason?: string
  toolQuery?: string
  contextHitCount?: number
  newHitCount?: number
  scopeCoverage?: number
  factCoverage?: number
}

/** 意图 agent 决策来源（逐字复制自基准 agent.ts）。 */
export type KnowledgeIntentDecisionSource =
  | 'local'
  | 'intent_agent'
  | 'local_fallback'

/** 意图 agent 追踪信息（逐字复制自基准 agent.ts）。 */
export interface KnowledgeIntentAgentTrace {
  triggered: boolean
  route: 'local' | 'knowledge_base' | 'web'
  confidence: number
  reason: string
  decisionSource: KnowledgeIntentDecisionSource
  latencyMs: number
  timedOut: boolean
  validation: 'valid' | 'fallback'
  fallbackReason?: string
  queryPlan?: KnowledgeIntentAgentQueryPlan
}

/** Agent 补证据追踪信息（逐字复制自基准 agent.ts）。 */
export interface KnowledgeAgentTrace {
  triggered: boolean
  initialGateStatus: 'pass' | 'degraded' | 'blocked'
  returnedGateStatus: 'pass' | 'degraded' | 'blocked'
  finalGateStatus: 'pass' | 'degraded' | 'blocked'
  attempts: number
  attemptedActions: string[]
  returnedHitCount: number
  mergedHitCount: number
  applied: boolean
  stopReason: KnowledgeAgentStopReason
  progressEvents?: KnowledgeAgentProgressEvent[]
}

/** 检索调试信息（逐字复制自基准 share-type knowledge-search.ts）。 */
export interface KnowledgeSearchDebugInfo {
  /** 用户输入的原始 query。 */
  originalQuery: string
  /** 会话短期记忆识别出的意图，仅用于追踪本轮指代消解。 */
  memoryIntent?: string | null
  /** 短期记忆是否改写了检索问题或本地处理了闲聊。 */
  memoryApplied?: boolean
  /** 短期记忆最终交给检索层的独立问题。 */
  memoryGroundedQuery?: string | null
  /** 会话短期记忆板摘要，用于解释当前讨论范围和目标。 */
  memoryBoardSummary?: string | null
  /** 记忆板来源：本地摘要、LLM 消解，或未生成。 */
  memoryBoardSource?: string | null
  /** 记忆板抽取后追加给召回层的提示词。 */
  memoryRetrievalHints?: string[]
  /** 实际进入召回扩展的记忆提示词。 */
  appliedMemoryRetrievalHints?: string[]
  /** 因本轮显式对象优先而丢弃的记忆提示词。 */
  droppedMemoryRetrievalHints?: string[]
  /** 本轮显式对象与会话记忆对象是否发生冲突。 */
  memoryHintConflict?: boolean
  /** 本轮短期记忆条目的命中与丢弃明细，用于排查上下文污染。 */
  memoryMatchDebug?: {
    selected: Array<{
      documentName: string
      identifiers: string[]
      sectionPath?: string | null
      firstSeen?: number
      lastSeen?: number
      mentionOrder?: number
      matchedTerms: string[]
      score: number
      reason: string
    }>
    dropped: Array<{
      documentName: string
      identifiers: string[]
      firstSeen?: number
      lastSeen?: number
      mentionOrder?: number
      reason: string
    }>
  }
  /** 短期记忆解析耗时。 */
  memoryClarificationCandidates?: Array<{
    documentName: string
    identifiers: string[]
    sectionPath?: string | null
    firstSeen?: number
    lastSeen?: number
    mentionOrder?: number
  }>
  memoryLatencyMs?: number
  /** 本轮关键阶段耗时，用于定位 P95 长尾。 */
  stageTimingsMs?: {
    memory?: number
    queryAnalysis?: number
    retrieval?: number
    embedding?: number
    agent?: number
    ce?: number
    qa?: number
    repair?: number
  }
  /**
   * 本轮答案是模型故障兜底文案（不是真实答案）。
   * 短期记忆读取历史消息时据此跳过该条，避免「当前回答模型不可用」被当成事实复述。
   */
  answerDegraded?: boolean
  /** 归一化后的 query。 */
  normalizedQuery: string
  /** 实际传给 BM25 的 query。 */
  bm25Query: string
  /** 实际传给向量召回的 query。 */
  vectorQuery: string
  /** 是否执行过 LLM query analysis。 */
  rewriteApplied: boolean
  /** 本次最终使用的召回模式。 */
  /** 本次最终使用的 BM25 权重。 */
  bm25Weight: number
  /** 本次最终使用的向量权重。 */
  vectorWeight: number
  /** BM25 召回候选数量。 */
  bm25HitCount: number
  /** 向量召回候选数量。 */
  vectorHitCount: number
  /** 本次 BM25、向量与内存融合共同使用的候选上限。 */
  candidateLimit?: number
  /** 实际送入 Cross-Encoder 的候选数量。 */
  ceCandidateCount?: number
  secondLevelRrfApplied?: boolean
  /** 二级 RRF 使用的独立 query 域。 */
  secondLevelRrfQueries?: string[]
  /** CE 精排前候选文档顺序，用于离线计算 candidate recall。 */
  candidateDocumentNames?: string[]
  /** 路由置信度。 */
  fallbackApplied?: boolean
  ragUserIntent?: string
  ragScopeMode?: string
  ragRetrievalMode?: string
  ragAnswerMode?: string
  scopeCoverage?: number
  factCoverage?: number
  retrievalScopeObjects?: Array<{
    value: string
    kind: string
    source: string
  }>
  /** 精确实体是否未在主检索 top hits 中覆盖。 */
  /** 本次检索保护的精确词。 */
  /** 本次检索排序阶段使用的排除降权词。 */
  excludedTerms?: string[]
  /** LLM 判断的 query 意图。 */
  /** 证据规划复杂度，用于判断本次是否走多事实/参考文档预算。 */
  /** 本次证据规划需要覆盖的关键证据词。 */
  evidenceTerms?: string[]
  /** 本次证据规划需要覆盖的字段槽位。 */
  evidenceFieldSlots?: string[]
  /** 用户明确请求但未映射到当前 profile 标准字段的名称。 */
  /** 本次证据规划需要覆盖的数字、阈值、时间等事实槽位。 */
  evidenceNumericTerms?: string[]
  /** 本次最终采用的动态上下文 chunk 数。 */
  effectiveTopK?: number
  /** 生成前计算得到的证据覆盖率。 */
  /** 是否触发同文档证据补全。 */
  evidenceExpansionApplied?: boolean
  /** 生成门禁判断结果。 */
  evidenceGateStatus?: 'pass' | 'degraded' | 'blocked'
  /** 通用证据充分性复核结果；用于解释为何弱覆盖率仍可停止补证据。 */
  /** Agent 补证据链路的独立追踪信息；纯检索接口保持为空。 */
  agentTrace?: KnowledgeAgentTrace
  intentAgentTrace?: KnowledgeIntentAgentTrace
}

