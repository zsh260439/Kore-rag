import type { KnowledgeSearchQuery } from './retrieval.types.js'
import type { SqlStatement } from './bm25-search.js'

export const EMBEDDING_METRIC = 'cosine'

// RED STUB：尚未构造 SQL。
export function buildVectorSql(_query: KnowledgeSearchQuery, _embedding: number[]): SqlStatement {
  return { sql: '', params: [] }
}

// RED STUB：距离→相似度换算未实现。
export function cosineSimilarity(_distance: number): number {
  return 0
}
