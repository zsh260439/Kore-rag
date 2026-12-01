import type { Pool } from 'pg'
import type { KnowledgeIndexBuilder } from '../retrieval/pg/index-builder.js'
import type { IndexBuildResult } from '@kore/share-type'
import { IndexBuilderPendingError, type IndexBuilderPort } from './knowledge.service.js'

export interface AIndexBuilderDeps {
  pool: Pool
  schema: string
  /** 检索分区（A）公开的索引构建器；消费其 buildKnowledgeIndex / embedCorpus 公开 API。 */
  indexBuilder: KnowledgeIndexBuilder
}

/**
 * A 分区索引构建端口适配：复用 KB 当前索引版本跑向量补齐构建，真实计数回读自 kore 表。
 * 缺口（如实标注）：新建 IndexVersion manifest、文档解析 / 切块尚未由 A 公开 API 暴露；
 * 该 KB 无索引版本、或单文档重建时该文档尚无片段，均诚实抛待接，不伪造构建成功。
 */
export function createAIndexBuilder(deps: AIndexBuilderDeps): IndexBuilderPort {
  return {
    async buildIndex(kbId: string, documentIds: string[]): Promise<IndexBuildResult> {
      const pointerResult = await deps.pool.query(
        `SELECT current_index_version_id FROM ${deps.schema}.knowledge_bases WHERE id = $1`,
        [kbId]
      )
      const pointer = (pointerResult.rows[0] as Record<string, unknown> | undefined)?.current_index_version_id
      const ivResult = await deps.pool.query(
        pointer === null || pointer === undefined
          ? `SELECT id, label FROM ${deps.schema}.index_versions
              WHERE knowledge_base_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`
          : `SELECT id, label FROM ${deps.schema}.index_versions WHERE id = $1`,
        [pointer === null || pointer === undefined ? kbId : String(pointer)]
      )
      if (ivResult.rows.length === 0) {
        throw new IndexBuilderPendingError('该 KB 尚无索引版本；文档解析 / 切块与 manifest 管线待检索分区接入')
      }
      const iv = ivResult.rows[0] as Record<string, unknown>
      const indexVersionId = String(iv.id)

      if (documentIds.length > 0) {
        const chunkResult = await deps.pool.query(
          `SELECT count(*)::int AS n FROM ${deps.schema}.knowledge_chunks
            WHERE knowledge_base_id = $1 AND index_version_id = $2 AND document_id = ANY($3::uuid[])`,
          [kbId, indexVersionId, documentIds]
        )
        if (Number((chunkResult.rows[0] as Record<string, unknown>).n) === 0) {
          throw new IndexBuilderPendingError('该文档尚无片段；文档解析 / 切块管线待检索分区接入')
        }
      }

      const build = await deps.indexBuilder.buildKnowledgeIndex({ kbId, indexVersionId, documentIds })
      const countResult = await deps.pool.query(
        `SELECT count(*)::int AS n, count(DISTINCT document_id)::int AS d
           FROM ${deps.schema}.knowledge_chunks
          WHERE knowledge_base_id = $1 AND index_version_id = $2
            AND (cardinality($3::uuid[]) = 0 OR document_id = ANY($3::uuid[]))`,
        [kbId, indexVersionId, documentIds]
      )
      const counts = countResult.rows[0] as Record<string, unknown>
      const ready = build.total === 0 || build.skipped === 0

      // 只有整批成功才写不可变 manifest 并切换 current；半批失败保留旧指针。
      if (ready) {
        const client = await deps.pool.connect()
        try {
          await client.query('BEGIN')
          await client.query(
            `INSERT INTO ${deps.schema}.index_version_items (index_version_id, document_id, revision_id)
             SELECT DISTINCT ON (c.index_version_id, c.document_id)
                    c.index_version_id, c.document_id, c.revision_id
               FROM ${deps.schema}.knowledge_chunks c
              WHERE c.knowledge_base_id = $1 AND c.index_version_id = $2
                AND (cardinality($3::uuid[]) = 0 OR c.document_id = ANY($3::uuid[]))
              ORDER BY c.index_version_id, c.document_id, c.created_at DESC, c.id DESC
             ON CONFLICT (index_version_id, document_id)
             DO UPDATE SET revision_id = EXCLUDED.revision_id`,
            [kbId, indexVersionId, documentIds]
          )
          await client.query(
            `UPDATE ${deps.schema}.knowledge_bases
                SET current_index_version_id = $2, updated_at = now()
              WHERE id = $1`,
            [kbId, indexVersionId]
          )
          await client.query('COMMIT')
        } catch (error) {
          await client.query('ROLLBACK')
          throw error
        } finally {
          client.release()
        }
      }

      return {
        indexVersionId,
        label: String(iv.label),
        documentCount: Number(counts.d),
        chunkCount: Number(counts.n),
        status: ready ? 'ready' : 'failed'
      }
    }
  }
}
