import type { GateResult, RetrievalHit } from '@kore/share-type'

/** 数据库候选行：一个 chunk 在当前 active revision / 绑定 indexVersion 下的快照。 */
export interface ChunkRow {
  chunkId: string
  documentId: string
  revisionId: string
  indexVersionId: string
  knowledgeBaseId: string
  documentName: string
  ext: string
  page: number | null
  section: string | null
  /** 文档内分块顺序；pipeline 的兄弟片段补全与去重按它稳定推进。 */
  sequence?: number | null
  /** 章节主标题；pipeline 的证据打分与重排会读。 */
  primaryTitle?: string | null
  content: string
  documentRole: string | null
  tags: string[]
  bm25Score: number | null
  vectorDistance: number | null
  deletedAt: string | null
}

/** 通道查询条件：kb / document / indexVersion 三处过滤必须同时出现。 */
export interface KnowledgeSearchQuery {
  query: string
  kbIds: string[]
  documentIds: string[]
  indexVersions: string[]
  limit: number
}

export interface RetrievalPort {
  bm25(query: KnowledgeSearchQuery): Promise<ChunkRow[]>
  vector(query: KnowledgeSearchQuery): Promise<ChunkRow[]>
}

export type ChannelName = 'bm25' | 'vector'

export interface ChannelResult {
  channel: ChannelName
  rows: ChunkRow[]
}

export interface Candidate {
  chunkId: string
  documentId: string
  revisionId: string
  indexVersionId: string
  knowledgeBaseId: string
  documentName: string
  ext: string
  page: number | null
  section: string | null
  content: string
  documentRole: string | null
  tags: string[]
  bm25Score: number | null
  vectorScore: number | null
  rrfScore: number
  matchedBy: ChannelName[]
  ceScore: number | null
  evidenceScore: number
  kept: boolean
  drop: 'low_score' | 'budget' | null
}

export interface FusionResult {
  candidates: Candidate[]
  candidateCount: number
  recalled: number
  duplicate: number
}

export interface FusionConfig {
  rrfK: number
  bm25Weight: number
  vectorWeight: number
}

export interface HitSignal {
  fullCoverage: number
  termMatches: number
  siblingIdentifierConflicts: number
  documentNameMatches: number
  excludedMatches: number
}

export interface EvidenceRequirement {
  id: string
  terms: string[]
}

export interface EvidenceItem {
  evidenceId: string
  citationIndex: number
  candidate: Candidate
}

export interface EvidenceBundle {
  items: EvidenceItem[]
  /** 标记 kept/drop 后的完整候选表，供命中表与守恒统计使用。 */
  candidates: Candidate[]
  keptCount: number
  chars: number
  droppedByThreshold: number
  droppedByBudget: number
}

export interface EvidenceBuildOptions {
  topK: number
  targetChars: number
  lowScoreThreshold: number | null
  requirements: EvidenceRequirement[]
}

export interface RetrievalConfig {
  bm25Weight: number
  vectorWeight: number
  rrfK: number
  finalK: number
  candidateMultiplier: number
  minCandidateLimit: number
  maxCandidateLimit: number
  lowScoreThreshold: number | null
  ceEnabled: boolean
  targetChars: number
  /** 查询分析/改写开关；关闭时执行器不调用 rewrite。 */
  queryAnalysisEnabled: boolean
}

export type PlanRoute = 'direct' | 'knowledge' | 'web' | 'mixed'

/** RAG 每个 run 只有一份计划；执行期间不得修改 route/channels/indexVersions。 */
export interface FixedRetrievalPlan {
  planId: string
  route: PlanRoute
  /** 原始查询；与 rewrittenQuery 分开保存，便于回放与引用定位。 */
  query: string
  rewrittenQuery: string | null
  kbIds: string[]
  documentIds: string[]
  indexVersions: string[]
  channels: Array<'knowledge' | 'web'>
  retrieval: RetrievalConfig
  requirements: EvidenceRequirement[]
  createdAt: string
}

export interface RetrievalOutcome {
  planId: string
  attempts: 1
  candidates: Candidate[]
  evidence: EvidenceBundle
  gate: GateResult
  hits: RetrievalHit[]
  /** 本次真实使用的候选上限（入 SQL LIMIT），不是配置里的静态最大值。 */
  candidateLimit: number
  candidateCount: number
  recalled: number
  kept: number
  drops: { low_score: number; duplicate: number; budget: number }
  ms: number | null
}

/**
 * 命中测试入参：只给一次查询 + 范围，不给计划。
 * rewrite 打开时走与线上同一套查询分析；config 只覆盖需要演示的项，其余用默认值。
 */
export interface HitTestOptions {
  query: string
  kbIds: string[]
  indexVersions: string[]
  documentIds?: string[]
  topK?: number
  rewrite?: boolean
  config?: Partial<RetrievalConfig>
  signal?: AbortSignal
}

/** 命中测试结果：保留双通道分数与 kept/drop 标记，UI 能还原「为什么这条排在这里」。 */
export interface HitTestResult {
  query: string
  candidates: Candidate[]
  candidateCount: number
  recalled: number
  kept: number
  drops: { low_score: number; duplicate: number; budget: number }
  ms: number | null
}
