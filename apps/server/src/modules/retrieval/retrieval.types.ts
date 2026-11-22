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
  limit: number
}

export interface HitSignal {
  structuredFullCoverage: number
  structuredTermMatches: number
  siblingIdentifierConflicts: number
  fullCoverage: number
  termMatches: number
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
  candidateCount: number
  recalled: number
  kept: number
  drops: { low_score: number; duplicate: number; budget: number }
  ms: number | null
}
