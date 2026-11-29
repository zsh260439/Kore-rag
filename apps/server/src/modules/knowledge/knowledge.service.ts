import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import type { RetrievalPort } from '../retrieval/retrieval.types.js'
import type {
  ConsoleStats,
  IndexVersionSummary,
  IndexBuildResult,
  KnowledgeBaseSummary,
  KnowledgeBaseStats,
  KnowledgeDocumentSummary,
  KnowledgeSearchResult,
  KnowledgeTrashDocument
} from '@kore/share-type'

/** KB / 文档不存在；控制器映射 404 NOT_FOUND。 */
export class KnowledgeNotFoundError extends Error {
  constructor(message = '知识库或文档不存在') {
    super(message)
    this.name = 'KnowledgeNotFoundError'
  }
}

/** 索引构建端口未接入 A 分区公开 API；控制器映射 501 INDEX_BUILD_PENDING，不伪造构建成功。 */
export class IndexBuilderPendingError extends Error {
  constructor(message = '索引构建管线尚未接入：embedding / 解析端口由检索分区提供，待接后开放') {
    super(message)
    this.name = 'IndexBuilderPendingError'
  }
}

/** 索引构建端口：由检索分区（A）暴露的公开构建 / 嵌入 API 接线；未注入时端点诚实返回待接。 */
export interface IndexBuilderPort {
  buildIndex(kbId: string, documentIds: string[]): Promise<IndexBuildResult>
}

export interface KnowledgeServiceDeps {
  pool: Pool
  schema: string
  builder?: IndexBuilderPort
  /** 命中测试复用检索分区的关键词通道；未注入时端点诚实返回待接。 */
  retrieval?: RetrievalPort
}

interface StatusBucket {
  indexed: number
  processing: number
  failed: number
}

/**
 * Console 知识库服务：KB / 文档 / 索引版本的真实 SQL 读写与统计聚合。
 * 计数全部来自 kore 表 COUNT/GROUP BY，空库为 0；不编造文档数、片段数或构建状态。
 * 写库范围仅限 kore schema，public 不触碰。
 */
export class KnowledgeService {
  constructor(private readonly deps: KnowledgeServiceDeps) {}

  private get kbTable(): string {
    return `${this.deps.schema}.knowledge_bases`
  }

  private get docTable(): string {
    return `${this.deps.schema}.knowledge_documents`
  }

  private get chunkTable(): string {
    return `${this.deps.schema}.knowledge_chunks`
  }

  private get ivTable(): string {
    return `${this.deps.schema}.index_versions`
  }

  async listKnowledgeBases(): Promise<KnowledgeBaseSummary[]> {
    const result = await this.deps.pool.query(
      `SELECT kb.id, kb.name, kb.description, kb.status, kb.created_at,
              GREATEST(
                kb.updated_at,
                (SELECT max(d.updated_at) FROM ${this.docTable} d
                  WHERE d.knowledge_base_id = kb.id),
                (SELECT max(iv.created_at) FROM ${this.ivTable} iv
                  WHERE iv.knowledge_base_id = kb.id)
              ) AS updated_at
         FROM ${this.kbTable} kb
        WHERE kb.status <> 'deleted'
        ORDER BY kb.created_at, kb.id`
    )
    return (result.rows as Array<Record<string, unknown>>).map(mapKbSummary)
  }

  async createKnowledgeBase(name: string, description: string | null): Promise<KnowledgeBaseSummary> {
    const id = randomUUID()
    const result = await this.deps.pool.query(
      `INSERT INTO ${this.kbTable} (id, name, description, status) VALUES ($1, $2, $3, 'active')
       RETURNING id, name, description, status, created_at, updated_at`,
      [id, name, description]
    )
    return mapKbSummary(result.rows[0] as Record<string, unknown>)
  }

  async updateKnowledgeBase(
    kbId: string,
    patch: { name?: string; description?: string | null }
  ): Promise<KnowledgeBaseSummary> {
    await this.assertKbExists(kbId)
    const result = await this.deps.pool.query(
      `UPDATE ${this.kbTable}
          SET name = COALESCE($2, name),
              description = CASE WHEN $4::boolean THEN $3 ELSE description END,
              updated_at = now()
        WHERE id = $1
       RETURNING id, name, description, status, created_at, updated_at`,
      [kbId, patch.name ?? null, patch.description ?? null, 'description' in patch]
    )
    return mapKbSummary(result.rows[0] as Record<string, unknown>)
  }

  async deleteKnowledgeBase(kbId: string): Promise<void> {
    await this.assertKbExists(kbId)
    await this.deps.pool.query(
      `UPDATE ${this.kbTable} SET status = 'deleted', updated_at = now() WHERE id = $1`,
      [kbId]
    )
  }

  async listDocuments(kbId: string): Promise<KnowledgeDocumentSummary[]> {
    await this.assertKbExists(kbId)
    const result = await this.deps.pool.query(
      `SELECT d.id, d.knowledge_base_id, d.name, d.ext, d.status, d.created_at, d.updated_at,
              (SELECT count(*)::int
                 FROM ${this.chunkTable} c
                WHERE c.document_id = d.id
                  AND c.revision_id = d.active_revision_id
                  AND c.index_version_id = (
                    SELECT iv.id FROM ${this.ivTable} iv
                     WHERE iv.knowledge_base_id = d.knowledge_base_id
                     ORDER BY iv.created_at DESC, iv.id DESC
                     LIMIT 1
                  )) AS chunk_count
         FROM ${this.docTable} d
        WHERE d.knowledge_base_id = $1 AND d.deleted_at IS NULL
        ORDER BY d.created_at, d.id`,
      [kbId]
    )
    return (result.rows as Array<Record<string, unknown>>).map(mapDocSummary)
  }

  /** 回收站：软删除的文档，按删除时间倒序。 */
  async listTrash(kbId: string): Promise<KnowledgeTrashDocument[]> {
    await this.assertKbExists(kbId)
    const result = await this.deps.pool.query(
      `SELECT d.id, d.knowledge_base_id, d.name, d.ext, d.status, d.deleted_at,
              (SELECT count(*)::int
                 FROM ${this.chunkTable} c
                WHERE c.document_id = d.id
                  AND c.revision_id = d.active_revision_id
                  AND c.index_version_id = (
                    SELECT iv.id FROM ${this.ivTable} iv
                     WHERE iv.knowledge_base_id = d.knowledge_base_id
                     ORDER BY iv.created_at DESC, iv.id DESC
                     LIMIT 1
                  )) AS chunk_count
         FROM ${this.docTable} d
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
    await this.assertKbExists(kbId)
    const result = await this.deps.pool.query(
      `UPDATE ${this.docTable}
          SET deleted_at = now(), updated_at = now()
        WHERE id = $1 AND knowledge_base_id = $2 AND deleted_at IS NULL
        RETURNING id`,
      [documentId, kbId]
    )
    if (result.rows.length === 0) throw new KnowledgeNotFoundError('文档不存在或已删除')
  }

  /** 恢复文档：清空 deleted_at。 */
  async restoreDocument(kbId: string, documentId: string): Promise<void> {
    await this.assertKbExists(kbId)
    const result = await this.deps.pool.query(
      `UPDATE ${this.docTable}
          SET deleted_at = NULL, updated_at = now()
        WHERE id = $1 AND knowledge_base_id = $2 AND deleted_at IS NOT NULL
        RETURNING id`,
      [documentId, kbId]
    )
    if (result.rows.length === 0) throw new KnowledgeNotFoundError('回收站中不存在该文档')
  }

  /**
   * 命中测试：只跑关键词通道，限定该 KB 最近索引版本与未删除文档。
   * 不写库、不改状态；无索引版本时返回空命中，不伪造分数。
   */
  async search(kbId: string, query: string, topK: number): Promise<KnowledgeSearchResult> {
    await this.assertKbExists(kbId)
    if (this.deps.retrieval === undefined) throw new IndexBuilderPendingError('检索端口未接入')
    const ivResult = await this.deps.pool.query(
      `SELECT id FROM ${this.ivTable}
        WHERE knowledge_base_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`,
      [kbId]
    )
    if (ivResult.rows.length === 0) return { query, hits: [] }
    const indexVersionId = String((ivResult.rows[0] as Record<string, unknown>).id)

    const rows = await this.deps.retrieval.bm25({
      query,
      kbIds: [kbId],
      documentIds: [],
      indexVersions: [indexVersionId],
      limit: topK
    })
    return {
      query,
      hits: rows.map((row) => ({
        chunkId: row.chunkId,
        documentId: row.documentId,
        documentName: row.documentName,
        section: row.section,
        page: row.page,
        content: row.content,
        bm25Score: row.bm25Score ?? 0
      }))
    }
  }

  async uploadDocument(kbId: string, name: string): Promise<KnowledgeDocumentSummary> {
    await this.assertKbExists(kbId)
    const id = randomUUID()
    const ext = extensionOf(name)
    const result = await this.deps.pool.query(
      `INSERT INTO ${this.docTable} (id, knowledge_base_id, name, ext, status)
       VALUES ($1, $2, $3, $4, 'dirty')
       RETURNING id, knowledge_base_id, name, ext, status, created_at, updated_at`,
      [id, kbId, name, ext]
    )
    const row = result.rows[0] as Record<string, unknown>
    return { ...mapDocSummary(row), chunkCount: 0 }
  }

  async consoleStats(): Promise<ConsoleStats> {
    // 已软删 KB 的数据不再计入总览，否则删库后总数不降，和列表口径打架。
    const liveKb = `knowledge_base_id IN (SELECT id FROM ${this.kbTable} WHERE status <> 'deleted')`
    const [kb, docs, chunks, iv, buckets] = await Promise.all([
      this.countRow(this.kbTable, "status <> 'deleted'"),
      this.countRow(this.docTable, `deleted_at IS NULL AND ${liveKb}`),
      this.activeManifestChunkCount(),
      this.countRow(this.ivTable, liveKb),
      this.statusBuckets(this.docTable, `deleted_at IS NULL AND ${liveKb}`)
    ])
    return {
      knowledgeBaseCount: kb,
      documentCount: docs,
      chunkCount: chunks,
      indexVersionCount: iv,
      documents: buckets,
      generatedAt: new Date().toISOString()
    }
  }

  async knowledgeBaseStats(kbId: string): Promise<KnowledgeBaseStats> {
    await this.assertKbExists(kbId)
    const [documents, deleted, chunks, indexVersions] = await Promise.all([
      this.countRow(this.docTable, 'knowledge_base_id = $1 AND deleted_at IS NULL', [kbId]),
      this.countRow(this.docTable, 'knowledge_base_id = $1 AND deleted_at IS NOT NULL', [kbId]),
      this.activeManifestChunkCount('c.knowledge_base_id = $1', [kbId]),
      this.listIndexVersions(kbId)
    ])
    // 状态桶只统计未删除文档，否则软删除文档会把「就绪」计数虚高。
    const buckets = await this.statusBuckets(this.docTable, 'knowledge_base_id = $1 AND deleted_at IS NULL', [kbId])
    return {
      kbId,
      documentCount: documents,
      chunkCount: chunks,
      indexVersionCount: indexVersions.length,
      documents: { ...buckets, deleted },
      indexVersions
    }
  }

  async buildIndex(kbId: string, documentIds: string[]): Promise<IndexBuildResult> {
    await this.assertKbExists(kbId)
    if (this.deps.builder === undefined) throw new IndexBuilderPendingError()
    return this.deps.builder.buildIndex(kbId, documentIds)
  }

  private async assertKbExists(kbId: string): Promise<void> {
    const result = await this.deps.pool.query(`SELECT id FROM ${this.kbTable} WHERE id = $1 AND status <> 'deleted'`, [kbId])
    if (result.rows.length === 0) throw new KnowledgeNotFoundError()
  }

  private async countRow(table: string, where: string, params: string[] = []): Promise<number> {
    const result = await this.deps.pool.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, params)
    return Number((result.rows[0] as Record<string, unknown>).n)
  }

  /**
   * 当前 IndexVersion manifest 下的活跃片分数：只计未删除 KB / 文档、文档 active revision。
   * 历史版本与历史 revision 不累计。
   */
  private async activeManifestChunkCount(where = 'TRUE', params: string[] = []): Promise<number> {
    const result = await this.deps.pool.query(
      `SELECT count(*)::int AS n
         FROM ${this.chunkTable} c
         JOIN ${this.docTable} d ON d.id = c.document_id
         JOIN ${this.kbTable} kb ON kb.id = c.knowledge_base_id
        WHERE kb.status <> 'deleted'
          AND d.deleted_at IS NULL
          AND c.revision_id = d.active_revision_id
          AND c.index_version_id = (
            SELECT iv.id FROM ${this.ivTable} iv
             WHERE iv.knowledge_base_id = c.knowledge_base_id
             ORDER BY iv.created_at DESC, iv.id DESC
             LIMIT 1
          )
          AND ${where}`,
      params
    )
    return Number((result.rows[0] as Record<string, unknown>).n)
  }

  private async statusBuckets(table: string, where: string, params: string[] = []): Promise<StatusBucket> {
    const result = await this.deps.pool.query(
      `SELECT status, count(*)::int AS n FROM ${table} WHERE ${where} GROUP BY status`,
      params
    )
    const buckets: StatusBucket = { indexed: 0, processing: 0, failed: 0 }
    for (const row of result.rows as Array<Record<string, unknown>>) {
      const status = String(row.status)
      if (status === 'indexed') buckets.indexed = Number(row.n)
      else if (status === 'processing') buckets.processing = Number(row.n)
      else if (status === 'failed') buckets.failed = Number(row.n)
    }
    return buckets
  }

  private async listIndexVersions(kbId: string): Promise<IndexVersionSummary[]> {
    const result = await this.deps.pool.query(
      `SELECT iv.id, iv.label, iv.created_at,
              (SELECT count(DISTINCT c.document_id)::int FROM ${this.chunkTable} c WHERE c.index_version_id = iv.id) AS document_count,
              (SELECT count(*)::int FROM ${this.chunkTable} c WHERE c.index_version_id = iv.id) AS chunk_count
         FROM ${this.ivTable} iv
        WHERE iv.knowledge_base_id = $1
        ORDER BY iv.created_at, iv.id`,
      [kbId]
    )
    return (result.rows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      label: String(row.label),
      createdAt: iso(row.created_at),
      documentCount: Number(row.document_count),
      chunkCount: Number(row.chunk_count),
      status: Number(row.chunk_count) > 0 ? 'ready' : 'dirty'
    }))
  }
}

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value)
}

function mapKbSummary(row: Record<string, unknown>): KnowledgeBaseSummary {
  return {
    id: String(row.id),
    name: String(row.name),
    description: (row.description as string | null) ?? null,
    status: String(row.status),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at)
  }
}

function mapDocSummary(row: Record<string, unknown>): KnowledgeDocumentSummary {
  return {
    id: String(row.id),
    knowledgeBaseId: String(row.knowledge_base_id),
    name: String(row.name),
    ext: (row.ext as string | null) ?? null,
    status: String(row.status),
    chunkCount: Number(row.chunk_count ?? 0),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at)
  }
}

function extensionOf(name: string): string | null {
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return null
  return name.slice(dot + 1).toLowerCase()
}
