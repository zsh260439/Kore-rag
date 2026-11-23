import type { PoolClient } from 'pg'

/**
 * 清理某文档非活跃修订的旧片段与旧修订行（仅调用方指定 schema；public 不碰）。
 * 外键顺序：先删旧片段（chunks→revisions），再删旧修订；当前活跃修订保留。
 * 供 ingest-kb 入库脚本与集成测试共用。
 */
export async function pruneStaleRevisions(
  client: PoolClient,
  schema: string,
  documentId: string,
  activeRevisionId: string
): Promise<void> {
  await client.query(
    `DELETE FROM ${schema}.knowledge_chunks
     WHERE document_id = $1 AND revision_id IS DISTINCT FROM $2`,
    [documentId, activeRevisionId]
  )
  await client.query(
    `DELETE FROM ${schema}.knowledge_document_revisions
     WHERE document_id = $1 AND id IS DISTINCT FROM $2`,
    [documentId, activeRevisionId]
  )
}
