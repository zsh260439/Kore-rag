import type {
  ChunkRow,
  KnowledgeSearchQuery,
  RetrievalPort
} from '../modules/retrieval/retrieval.types.js'

/**
 * 内存检索端口适配器：与 PG 适配器实现同一 RetrievalPort 接口。
 * 过滤条件与真实 SQL 构造器保持一致：未删除、kb、indexVersion、document 三处 scope 同时命中；
 * 排序分别按 bm25Score 降序、vectorDistance 升序，rank 由融合层按位置计算。
 */
export function createFixtureRetrievalPort(rows: ChunkRow[]): RetrievalPort {
  const matchScope = (row: ChunkRow, query: KnowledgeSearchQuery): boolean =>
    row.deletedAt === null &&
    query.kbIds.includes(row.knowledgeBaseId) &&
    query.indexVersions.includes(row.indexVersionId) &&
    (query.documentIds.length === 0 || query.documentIds.includes(row.documentId))

  return {
    async bm25(query: KnowledgeSearchQuery): Promise<ChunkRow[]> {
      return rows
        .filter((row) => matchScope(row, query) && row.bm25Score !== null)
        .sort((left, right) => (right.bm25Score ?? 0) - (left.bm25Score ?? 0))
        .slice(0, query.limit)
    },
    async vector(query: KnowledgeSearchQuery): Promise<ChunkRow[]> {
      return rows
        .filter((row) => matchScope(row, query) && row.vectorDistance !== null)
        .sort((left, right) => (left.vectorDistance ?? 1) - (right.vectorDistance ?? 1))
        .slice(0, query.limit)
    }
  }
}
