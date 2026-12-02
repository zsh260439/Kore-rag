import type { Pool } from 'pg'
import type { KnowledgeIndexBuilder } from '../retrieval/pg/index-builder.js'
import type { IndexBuildResult } from '@kore/share-type'
import type { IndexBuilderPort } from './internal/knowledge.contracts.js'
import { IndexBuilderPendingError } from './internal/knowledge.errors.js'

export interface AIndexBuilderDeps {
  pool: Pool
  schema: string
  /** 检索分区（A）公开的索引构建器；消费其 buildKnowledgeIndex / embedCorpus 公开 API。 */
  indexBuilder: KnowledgeIndexBuilder
}

/**
 * A 分区索引构建端口适配：对指定（缺省为当前）索引版本跑向量补齐，真实计数回读自 kore 表。
 * 显式传 indexVersionId 用于「新建版本」：新版本行已由调用方写入，这里只负责嵌向量、写清单、切指针。
 */
export function createAIndexBuilder(deps: AIndexBuilderDeps): IndexBuilderPort {
  return {
    async buildIndex(
      kbId: string,
      documentIds: string[],
      explicitIndexVersionId?: string
    ): Promise<IndexBuildResult> {
      let ivResult
      if (explicitIndexVersionId !== undefined) {
        ivResult = await deps.pool.query(
          `SELECT id, label FROM ${deps.schema}.index_versions WHERE id = $1 AND knowledge_base_id = $2`,
          [explicitIndexVersionId, kbId]
        )
      } else {
        const pointerResult = await deps.pool.query(
          `SELECT current_index_version_id FROM ${deps.schema}.knowledge_bases WHERE id = $1`,
          [kbId]
        )
        const pointer = (pointerResult.rows[0] as Record<string, unknown> | undefined)
          ?.current_index_version_id
        ivResult = await deps.pool.query(
          pointer === null || pointer === undefined
            ? `SELECT id, label FROM ${deps.schema}.index_versions
                WHERE knowledge_base_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`
            : `SELECT id, label FROM ${deps.schema}.index_versions WHERE id = $1`,
          [pointer === null || pointer === undefined ? kbId : String(pointer)]
        )
      }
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
          // 文档的 active revision 必须跟着当前版本走，否则切回历史版本后列表会读到另一个版本的片段。
          await client.query(
            `UPDATE ${deps.schema}.knowledge_documents d
                SET active_revision_id = i.revision_id
               FROM ${deps.schema}.index_version_items i
              WHERE d.knowledge_base_id = $1
                AND i.index_version_id = $2
                AND i.document_id = d.id`,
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
        status: ready ? 'ready' : 'failed',
        // 解析失败由调用方（knowledge.service）判定并回填，这里只负责向量与清单
        failedDocuments: []
      }
    }
  }
}
