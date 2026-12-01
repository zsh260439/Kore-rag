/**
 * 负责：索引版本行的创建 / 指针切换 / 当前版本解析。
 * 不负责：重切文档与统计聚合。
 * 被谁调用：knowledge.build.service 与 knowledge.service（回滚入口）。
 */
import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import type { StructureAwareChunkConfig } from '@kore/share-type'
import { createEmbeddingPort } from '../llm/embedding/create-embedding-port.js'
import { KnowledgeNotFoundError } from './internal/knowledge.errors.js'
import { assertKbExists, knowledgeTables, type KnowledgeTables } from './internal/knowledge.shared.js'

export interface KnowledgeIndexVersionsDeps {
  pool: Pool
  schema: string
}

export class KnowledgeIndexVersionsService {
  private readonly tables: KnowledgeTables

  constructor(private readonly deps: KnowledgeIndexVersionsDeps) {
    this.tables = knowledgeTables(deps.schema)
  }

  /** 上传前确保 KB 有可用索引版本：没有就新建 v{n} 并把 manifest 写成真实解析 / 切块配置。 */
  async ensureIndexVersion(kbId: string, chunkConfig: StructureAwareChunkConfig): Promise<string> {
    const pointer = await this.deps.pool.query(
      `SELECT COALESCE(
                (SELECT current_index_version_id FROM ${this.tables.kb} WHERE id = $1),
                (SELECT id FROM ${this.tables.iv}
                  WHERE knowledge_base_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)
              ) AS id`,
      [kbId]
    )
    const existing = (pointer.rows[0] as Record<string, unknown>).id
    if (existing !== null && existing !== undefined) return String(existing)

    const id = randomUUID()
    const countResult = await this.deps.pool.query(
      `SELECT count(*)::int AS n FROM ${this.tables.iv} WHERE knowledge_base_id = $1`,
      [kbId]
    )
    const embedding = createEmbeddingPort()
    await this.deps.pool.query(
      `INSERT INTO ${this.tables.iv}
         (id, knowledge_base_id, label, parser, chunk_strategy, chunk_size, chunk_overlap,
          embedding_model, embedding_dimensions, distance_metric)
       VALUES ($1, $2, $3, '按扩展名匹配', 'heading_recursive', $4, $5, $6, $7, 'cosine')`,
      [
        id,
        kbId,
        `v${Number((countResult.rows[0] as Record<string, unknown>).n) + 1}`,
        chunkConfig.targetChars,
        chunkConfig.overlapChars,
        embedding.available ? embedding.model : null,
        embedding.available ? embedding.dimensions : null
      ]
    )
    await this.deps.pool.query(
      `UPDATE ${this.tables.kb} SET current_index_version_id = $2, updated_at = now() WHERE id = $1`,
      [kbId, id]
    )
    return id
  }

  /** 当前索引版本；没有则返回 null（新建的第一个版本没有可继承的来源）。 */
  async currentIndexVersionId(kbId: string): Promise<string | null> {
    const result = await this.deps.pool.query(
      `SELECT COALESCE(
                (SELECT current_index_version_id FROM ${this.tables.kb} WHERE id = $1),
                (SELECT id FROM ${this.tables.iv}
                  WHERE knowledge_base_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)
              ) AS id`,
      [kbId]
    )
    const id = (result.rows[0] as Record<string, unknown>).id
    return id === null || id === undefined ? null : String(id)
  }

  /** 新建索引版本行：manifest 按本次真实使用的切块参数与当前向量模型写入。 */
  async createIndexVersion(kbId: string, label: string, chunkConfig: StructureAwareChunkConfig): Promise<string> {
    const id = randomUUID()
    const embedding = createEmbeddingPort()
    await this.deps.pool.query(
      `INSERT INTO ${this.tables.iv}
         (id, knowledge_base_id, label, parser, chunk_strategy, chunk_size, chunk_overlap,
          embedding_model, embedding_dimensions, distance_metric)
       VALUES ($1, $2, $3, '按扩展名匹配', 'heading_recursive', $4, $5, $6, $7, 'cosine')`,
      [
        id,
        kbId,
        label,
        chunkConfig.targetChars,
        chunkConfig.overlapChars,
        embedding.available ? embedding.model : null,
        embedding.available ? embedding.dimensions : null
      ]
    )
    return id
  }

  /** 切换当前索引版本：只改 KB 指针，历史 run 仍读各自 manifest。 */
  async setCurrentIndexVersion(kbId: string, indexVersionId: string): Promise<void> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    const client = await this.deps.pool.connect()
    try {
      await client.query('BEGIN')
      const result = await client.query(
        `UPDATE ${this.tables.kb}
            SET current_index_version_id = $2, updated_at = now()
          WHERE id = $1
            AND EXISTS (SELECT 1 FROM ${this.tables.iv} iv
                         WHERE iv.id = $2 AND iv.knowledge_base_id = $1)`,
        [kbId, indexVersionId]
      )
      if (result.rowCount === 0) {
        await client.query('ROLLBACK')
        throw new KnowledgeNotFoundError('索引版本不存在')
      }
      // 文档的 active revision 跟着版本走，否则切回历史版本后列表读到的是另一个版本的片段。
      await client.query(
        `UPDATE ${this.tables.doc} d
            SET active_revision_id = i.revision_id
           FROM ${this.tables.items} i
          WHERE d.knowledge_base_id = $1
            AND i.index_version_id = $2
            AND i.document_id = d.id`,
        [kbId, indexVersionId]
      )
      await client.query('COMMIT')
    } catch (error) {
      if (!(error instanceof KnowledgeNotFoundError)) await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }
}
