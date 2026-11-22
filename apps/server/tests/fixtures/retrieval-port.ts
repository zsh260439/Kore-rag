import type {
  ChunkRow,
  KnowledgeSearchQuery,
  RetrievalPort
} from '../../src/modules/retrieval/retrieval.types.js'

export interface RecordingPort extends RetrievalPort {
  calls: Array<{ channel: 'bm25' | 'vector'; query: KnowledgeSearchQuery }>
}

/**
 * 端口级 fixture：与 PG 适配器同样按 kb / document / indexVersion / active 过滤，
 * 顺序分别按 bm25Score 降序与 vectorDistance 升序，rank 由调用方按位置计算。
 * 真实 PostgreSQL/pgvector 集成测试在 P5 用同一组过滤条件复核（G0-N2）。
 */
export function createPort(rows: ChunkRow[]): RecordingPort {
  const calls: RecordingPort['calls'] = []

  const filter = (query: KnowledgeSearchQuery): ChunkRow[] =>
    rows.filter(
      (row) =>
        row.deletedAt === null &&
        query.kbIds.includes(row.knowledgeBaseId) &&
        query.indexVersions.includes(row.indexVersionId) &&
        (query.documentIds.length === 0 || query.documentIds.includes(row.documentId))
    )

  return {
    calls,
    async bm25(query: KnowledgeSearchQuery): Promise<ChunkRow[]> {
      calls.push({ channel: 'bm25', query })
      return filter(query)
        .filter((row) => row.bm25Score !== null)
        .sort((left, right) => (right.bm25Score ?? 0) - (left.bm25Score ?? 0))
        .slice(0, query.limit)
    },
    async vector(query: KnowledgeSearchQuery): Promise<ChunkRow[]> {
      calls.push({ channel: 'vector', query })
      return filter(query)
        .filter((row) => row.vectorDistance !== null)
        .sort((left, right) => (left.vectorDistance ?? 1) - (right.vectorDistance ?? 1))
        .slice(0, query.limit)
    }
  }
}
