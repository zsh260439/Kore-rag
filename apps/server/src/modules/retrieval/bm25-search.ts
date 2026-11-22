import type { KnowledgeSearchQuery } from './retrieval.types.js'

export interface SqlStatement {
  sql: string
  params: unknown[]
}

export const BM25_INDEX_NAME = 'knowledge_chunks_bm25_idx'

// RED STUB：尚未构造 SQL，返回空语句，等待实现。
export function buildBm25Sql(_query: KnowledgeSearchQuery): SqlStatement {
  return { sql: '', params: [] }
}
