/**
 * 负责：回收站列表、软删除 / 恢复、到期清理与磁盘文件释放。
 * 不负责：文档列表、分块详情与上传。
 * 被谁调用：knowledge.service（门面）。
 */
import { rmSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import type { Pool } from 'pg'
import type { KnowledgeTrashDocument } from '@kore/share-type'
import { TRASH_RETENTION_MS } from './ingestion/knowledge-document.constants.js'
import { KnowledgeNotFoundError } from './internal/knowledge.errors.js'
import { iso } from './internal/knowledge.queries.js'
import { assertKbExists, knowledgeTables, uploadRoot, type KnowledgeTables } from './internal/knowledge.shared.js'

export interface KnowledgeTrashDeps {
  pool: Pool
  schema: string
}

export class KnowledgeTrashService {
  private readonly tables: KnowledgeTables

  constructor(private readonly deps: KnowledgeTrashDeps) {
    this.tables = knowledgeTables(deps.schema)
  }

  /** 回收站：软删除的文档，按删除时间倒序。 */
  async listTrash(kbId: string): Promise<KnowledgeTrashDocument[]> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    const result = await this.deps.pool.query(
      `SELECT d.id, d.knowledge_base_id, d.name, d.ext, d.status, d.deleted_at,
              (SELECT count(*)::int
                 FROM ${this.tables.chunk} c
                WHERE c.document_id = d.id
                  AND c.revision_id = d.active_revision_id
                  AND c.index_version_id = COALESCE(
                    (SELECT kb.current_index_version_id FROM ${this.tables.kb} kb
                      WHERE kb.id = d.knowledge_base_id),
                    (SELECT iv.id FROM ${this.tables.iv} iv
                      WHERE iv.knowledge_base_id = d.knowledge_base_id
                      ORDER BY iv.created_at DESC, iv.id DESC
                      LIMIT 1)
                  )) AS chunk_count
         FROM ${this.tables.doc} d
        WHERE d.knowledge_base_id = $1 AND d.deleted_at IS NOT NULL
        ORDER BY d.deleted_at DESC, d.id`,
      [kbId]
    )
    return (result.rows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      knowledgeBaseId: String(row.knowledge_base_id),
      name: String(row.name),
      ext: (row.ext as string | null) ?? null,
      status: String(row.status),
      chunkCount: Number(row.chunk_count ?? 0),
      deletedAt: iso(row.deleted_at)
    }))
  }

  /** 软删除文档：只置 deleted_at，保留 chunk 与 revision 以便恢复。 */
  async deleteDocument(kbId: string, documentId: string): Promise<void> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    const result = await this.deps.pool.query(
      `UPDATE ${this.tables.doc}
          SET deleted_at = now(), updated_at = now()
        WHERE id = $1 AND knowledge_base_id = $2 AND deleted_at IS NULL
        RETURNING id`,
      [documentId, kbId]
    )
    if (result.rows.length === 0) throw new KnowledgeNotFoundError('文档不存在或已删除')
  }

  /** 恢复文档：清空 deleted_at。 */
  async restoreDocument(kbId: string, documentId: string): Promise<void> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    const result = await this.deps.pool.query(
      `UPDATE ${this.tables.doc}
          SET deleted_at = NULL, updated_at = now()
        WHERE id = $1 AND knowledge_base_id = $2 AND deleted_at IS NOT NULL
        RETURNING id`,
      [documentId, kbId]
    )
    if (result.rows.length === 0) throw new KnowledgeNotFoundError('回收站中不存在该文档')
  }

  /**
   * 回收站到期清理：删掉超过保留期的软删文档，连同片段、修订、版本绑定与磁盘原文件。
   * 多表删除放在同一事务里，避免中途失败留下既恢复不了又删不掉的半删文档。
   */
  async purgeExpiredTrash(retentionMs: number = TRASH_RETENTION_MS): Promise<{ documents: number; files: number }> {
    const client = await this.deps.pool.connect()
    let expired: Array<{ id: string; source_path: string | null }> = []
    try {
      await client.query('BEGIN')
      const result = await client.query(
        `SELECT id, source_path FROM ${this.tables.doc}
          WHERE deleted_at IS NOT NULL
            AND deleted_at < now() - ($1::double precision * interval '1 millisecond')
          FOR UPDATE`,
        [retentionMs]
      )
      expired = result.rows as Array<{ id: string; source_path: string | null }>
      if (expired.length > 0) {
        const ids = expired.map((row) => row.id)
        await client.query(`DELETE FROM ${this.tables.items} WHERE document_id = ANY($1::uuid[])`, [ids])
        await client.query(`DELETE FROM ${this.tables.chunk} WHERE document_id = ANY($1::uuid[])`, [ids])
        // documents.active_revision_id 引用修订表，必须先清指针再删修订
        await client.query(`UPDATE ${this.tables.doc} SET active_revision_id = NULL WHERE id = ANY($1::uuid[])`, [ids])
        await client.query(`DELETE FROM ${this.tables.revision} WHERE document_id = ANY($1::uuid[])`, [ids])
        await client.query(`DELETE FROM ${this.tables.doc} WHERE id = ANY($1::uuid[])`, [ids])
      }
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
    // 文件删在事务之后：DB 回滚时不能把原文件提前删掉
    const root = uploadRoot()
    let files = 0
    for (const row of expired) {
      if (row.source_path === null) continue
      const path = resolve(row.source_path)
      if (!path.startsWith(`${root}${sep}`)) continue
      rmSync(path, { force: true })
      files += 1
    }
    return { documents: expired.length, files }
  }
}
