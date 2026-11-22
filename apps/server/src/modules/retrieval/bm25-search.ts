import type { KnowledgeSearchQuery } from './retrieval.types.js'

export interface SqlStatement {
  sql: string
  params: unknown[]
}

export const BM25_INDEX_NAME = 'knowledge_chunks_bm25_idx'

/**
 * 关键词通道：pg_search（pdb）扩展打分，rank 由返回顺序在融合层生成。
 * 三处 scope 过滤必须同时存在：kb、当前绑定 indexVersion、文档 active revision 且未删除。
 */
const BM25_SQL = `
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
  COALESCE(pdb.score(c.id), 0)::float8 AS "bm25Score",
  NULL::float8 AS "vectorDistance",
  d.deleted_at AS "deletedAt"
FROM knowledge_chunks AS c
INNER JOIN knowledge_documents AS d ON d.id = c.document_id
WHERE c.content @@@ pdb.parse($1, lenient => true)
  AND d.status = 'indexed'
  AND d.deleted_at IS NULL
  AND c.revision_id = d.active_revision_id
  AND c.knowledge_base_id = ANY($2::uuid[])
  AND c.index_version_id = ANY($3::uuid[])
  AND (cardinality($4::uuid[]) = 0 OR c.document_id = ANY($4::uuid[]))
ORDER BY "bm25Score" DESC, c.id
LIMIT $5`

export function buildBm25Sql(query: KnowledgeSearchQuery): SqlStatement {
  return {
    sql: BM25_SQL.trim(),
    params: [
      normalizeBm25Query(query.query),
      query.kbIds,
      query.indexVersions,
      query.documentIds,
      query.limit
    ]
  }
}

function normalizeBm25Query(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}
