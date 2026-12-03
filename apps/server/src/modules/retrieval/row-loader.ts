/**
 * 负责：按 chunk id 回读完整行，给完整流水线里不在原始双通道结果中的参考/兄弟片段
 *       补 revisionId / indexVersionId / ext / page 等引用定位字段。
 * 不负责：候选排序；行必须属于当前 active revision 与绑定 indexVersion。
 */

import type { Pool } from 'pg'

import { mapChunkRow } from './pg/pg-retrieval-port.js'
import type { ChunkRow } from './retrieval.types.js'

const ROWS_BY_ID_SQL = `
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
  c.sequence AS "sequence",
  c.primary_title AS "primaryTitle",
  c.content AS "content",
  c.document_role AS "documentRole",
  c.tags AS "tags",
  NULL::float8 AS "bm25Score",
  NULL::float8 AS "vectorDistance",
  d.deleted_at AS "deletedAt"
FROM knowledge_chunks AS c
INNER JOIN knowledge_documents AS d ON d.id = c.document_id
WHERE c.id = ANY($1::uuid[])
  AND d.status = 'indexed'
  AND d.deleted_at IS NULL
  AND c.revision_id = d.active_revision_id
  AND c.knowledge_base_id = ANY($2::uuid[])
  AND c.index_version_id = ANY($3::uuid[])
  AND (cardinality($4::uuid[]) = 0 OR c.document_id = ANY($4::uuid[]))`

export async function loadChunkRows(input: {
  pool: Pool
  schema?: string
  chunkIds: string[]
  kbIds: string[]
  indexVersions: string[]
  documentIds: string[]
}): Promise<Map<string, ChunkRow>> {
  if (input.chunkIds.length === 0) {
    return new Map()
  }

  const client = await input.pool.connect()
  try {
    if (input.schema !== undefined) {
      await client.query(`SET search_path TO ${input.schema}, public`)
    }
    const result = await client.query(ROWS_BY_ID_SQL, [
      input.chunkIds,
      input.kbIds,
      input.indexVersions,
      input.documentIds
    ])
    return new Map(
      (result.rows as Array<Record<string, unknown>>).map((row) => {
        const mapped = mapChunkRow(row)
        return [mapped.chunkId, mapped]
      })
    )
  } finally {
    client.release()
  }
}
