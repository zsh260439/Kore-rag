import type { KnowledgeSearchQuery } from './retrieval.types.js'
import type { SqlStatement } from './bm25-search.js'

/** 距离度量写进 index snapshot；换度量必须新索引版本，不能就地改公式。 */
export const EMBEDDING_METRIC = 'cosine'

const VECTOR_SQL = `
SELECT
  c.id AS "chunkId",
  c.document_id AS "documentId",
  c.revision_id AS "revisionId",
  c.index_version_id AS "indexVersionId",
  c.knowledge_base_id AS "knowledgeBaseId",
  d.name AS "documentName",
  d.ext AS "ext",
  c.page AS "page",
  c.section_path AS "section",
  c.content AS "content",
  c.document_role AS "documentRole",
  c.tags AS "tags",
  NULL::float8 AS "bm25Score",
  (c.embedding <=> $4::vector)::float8 AS "vectorDistance",
  d.deleted_at AS "deletedAt"
FROM knowledge_chunks AS c
INNER JOIN knowledge_documents AS d ON d.id = c.document_id
WHERE d.status = 'indexed'
  AND d.deleted_at IS NULL
  AND c.revision_id = d.active_revision_id
  AND c.knowledge_base_id = ANY($1::uuid[])
  AND (cardinality($2::uuid[]) = 0 OR c.document_id = ANY($2::uuid[]))
  AND c.index_version_id = ANY($3::uuid[])
  AND c.embedding IS NOT NULL
ORDER BY c.embedding <=> $4::vector
LIMIT $5`

export function buildVectorSql(query: KnowledgeSearchQuery, embedding: number[]): SqlStatement {
  return {
    sql: VECTOR_SQL.trim(),
    params: [query.kbIds, query.documentIds, query.indexVersions, toVectorLiteral(embedding), query.limit]
  }
}

/** cosine 距离 → 相似度；只在 adapter 内换算，命中表同时保留原始距离口径。 */
export function cosineSimilarity(distance: number): number {
  return Number((1 - distance).toFixed(6))
}

function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(',')}]`
}
