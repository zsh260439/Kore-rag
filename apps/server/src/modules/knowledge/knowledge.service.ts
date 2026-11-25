import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import type {
  ConsoleStats,
  IndexVersionSummary,
  KnowledgeBaseSummary,
  KnowledgeBaseStats,
  KnowledgeDocumentSummary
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

export interface IndexBuildResult {
  indexVersionId: string
  label: string
  documentCount: number
  chunkCount: number
  status: 'ready' | 'failed'
}

/** 索引构建端口：由检索分区（A）暴露的公开构建 / 嵌入 API 接线；未注入时端点诚实返回待接。 */
export interface IndexBuilderPort {
  buildIndex(kbId: string, documentIds: string[]): Promise<IndexBuildResult>
}

export interface KnowledgeServiceDeps {
  pool: Pool
  schema: string
  builder?: IndexBuilderPort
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
      `SELECT id, name, status, created_at, updated_at
         FROM ${this.kbTable}
        WHERE status <> 'deleted'
        ORDER BY created_at`
    )
    return (result.rows as Array<Record<string, unknown>>).map(mapKbSummary)
  }

  async createKnowledgeBase(name: string): Promise<KnowledgeBaseSummary> {
    const id = randomUUID()
    const result = await this.deps.pool.query(
      `INSERT INTO ${this.kbTable} (id, name, status) VALUES ($1, $2, 'active')
       RETURNING id, name, status, created_at, updated_at`,
      [id, name]
    )
    return mapKbSummary(result.rows[0] as Record<string, unknown>)
  }

  async renameKnowledgeBase(kbId: string, name: string): Promise<KnowledgeBaseSummary> {
    await this.assertKbExists(kbId)
    const result = await this.deps.pool.query(
      `UPDATE ${this.kbTable} SET name = $2, updated_at = now() WHERE id = $1
       RETURNING id, name, status, created_at, updated_at`,
      [kbId, name]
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
              (SELECT count(*)::int FROM ${this.chunkTable} c WHERE c.document_id = d.id) AS chunk_count
         FROM ${this.docTable} d
        WHERE d.knowledge_base_id = $1 AND d.deleted_at IS NULL
        ORDER BY d.created_at`,
      [kbId]
    )
    return (result.rows as Array<Record<string, unknown>>).map(mapDocSummary)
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
    const [kb, docs, chunks, iv, buckets] = await Promise.all([
      this.countRow(this.kbTable, "status <> 'deleted'"),
      this.countRow(this.docTable, 'deleted_at IS NULL'),
      this.countRow(this.chunkTable, '1=1'),
      this.countRow(this.ivTable, '1=1'),
      this.statusBuckets(this.docTable, 'deleted_at IS NULL')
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
      this.countRow(this.chunkTable, 'knowledge_base_id = $1', [kbId]),
      this.listIndexVersions(kbId)
    ])
    const buckets = await this.statusBuckets(this.docTable, 'knowledge_base_id = $1', [kbId])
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
        ORDER BY iv.created_at`,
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
