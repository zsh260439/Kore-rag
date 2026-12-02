/**
 * 负责：knowledge 模块门面——知识库 CRUD、文档/版本/统计/检索的委托入口。
 * 不负责：具体 SQL 与构建编排；这些在 documents / build / stats / search 子服务。
 * 被谁调用：knowledge.controller 与 knowledge.module。
 */
import { randomUUID } from 'node:crypto'
import type {
  ConsoleStats,
  IndexBuildResult,
  KnowledgeBaseStats,
  KnowledgeBaseSummary,
  KnowledgeDocumentChunks,
  KnowledgeDocumentSummary,
  KnowledgeSearchResult,
  KnowledgeTrashDocument
} from '@kore/share-type'
import type { DocumentIndexResult } from './ingestion/index.js'
import type { KnowledgeServiceDeps } from './internal/knowledge.contracts.js'
import { assertKbExists, knowledgeTables, type KnowledgeTables } from './internal/knowledge.shared.js'
import { mapKbSummary } from './internal/knowledge.queries.js'
import { KnowledgeBuildService } from './knowledge.build.service.js'
import { KnowledgeDocumentsService } from './knowledge.documents.service.js'
import { KnowledgeSearchService } from './knowledge.search.service.js'
import { KnowledgeStatsService } from './knowledge.stats.service.js'
import { KnowledgeTrashService } from './knowledge.trash.service.js'

export type { IndexBuilderPort, KnowledgeServiceDeps, SettingsReader } from './internal/knowledge.contracts.js'
export {
  IndexBuilderPendingError,
  KnowledgeBuildInProgressError,
  KnowledgeNotFoundError
} from './internal/knowledge.errors.js'

/**
 * Console 知识库服务门面：KB 列表/创建/修改/删除直接落 SQL，
 * 文档、构建、统计、命中测试委托给对应子服务；对外方法签名保持不变。
 */
export class KnowledgeService {
  private readonly tables: KnowledgeTables
  private readonly buildService: KnowledgeBuildService
  private readonly documentsService: KnowledgeDocumentsService
  private readonly statsService: KnowledgeStatsService
  private readonly searchService: KnowledgeSearchService
  private readonly trashService: KnowledgeTrashService

  constructor(private readonly deps: KnowledgeServiceDeps) {
    this.tables = knowledgeTables(deps.schema)
    this.buildService = new KnowledgeBuildService(deps)
    this.documentsService = new KnowledgeDocumentsService(deps, this.buildService)
    this.statsService = new KnowledgeStatsService(deps)
    this.searchService = new KnowledgeSearchService(deps)
    this.trashService = new KnowledgeTrashService(deps)
  }

  async listKnowledgeBases(): Promise<KnowledgeBaseSummary[]> {
    const result = await this.deps.pool.query(
      `SELECT kb.id, kb.name, kb.description, kb.status, kb.created_at,
              kb.current_index_version_id,
              GREATEST(
                kb.updated_at,
                (SELECT max(d.updated_at) FROM ${this.tables.doc} d
                  WHERE d.knowledge_base_id = kb.id),
                (SELECT max(iv.created_at) FROM ${this.tables.iv} iv
                  WHERE iv.knowledge_base_id = kb.id)
              ) AS updated_at
         FROM ${this.tables.kb} kb
        WHERE kb.status <> 'deleted'
        ORDER BY kb.created_at DESC, kb.id DESC`
    )
    return (result.rows as Array<Record<string, unknown>>).map(mapKbSummary)
  }

  async createKnowledgeBase(name: string, description: string | null): Promise<KnowledgeBaseSummary> {
    const id = randomUUID()
    const result = await this.deps.pool.query(
      `INSERT INTO ${this.tables.kb} (id, name, description, status) VALUES ($1, $2, $3, 'active')
       RETURNING id, name, description, status, current_index_version_id, created_at, updated_at`,
      [id, name, description]
    )
    return mapKbSummary(result.rows[0] as Record<string, unknown>)
  }

  async updateKnowledgeBase(
    kbId: string,
    patch: { name?: string; description?: string | null }
  ): Promise<KnowledgeBaseSummary> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    const result = await this.deps.pool.query(
      `UPDATE ${this.tables.kb}
          SET name = COALESCE($2, name),
              description = CASE WHEN $4::boolean THEN $3 ELSE description END,
              updated_at = now()
        WHERE id = $1
       RETURNING id, name, description, status, current_index_version_id, created_at, updated_at`,
      [kbId, patch.name ?? null, patch.description ?? null, 'description' in patch]
    )
    return mapKbSummary(result.rows[0] as Record<string, unknown>)
  }

  async deleteKnowledgeBase(kbId: string): Promise<void> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    await this.deps.pool.query(
      `UPDATE ${this.tables.kb} SET status = 'deleted', updated_at = now() WHERE id = $1`,
      [kbId]
    )
  }

  listDocuments(kbId: string): Promise<KnowledgeDocumentSummary[]> {
    return this.documentsService.listDocuments(kbId)
  }

  listTrash(kbId: string): Promise<KnowledgeTrashDocument[]> {
    return this.trashService.listTrash(kbId)
  }

  documentChunks(
    kbId: string,
    documentId: string,
    cursor: { sequence: number; id: string } | null,
    limit: number
  ): Promise<KnowledgeDocumentChunks> {
    return this.documentsService.documentChunks(kbId, documentId, cursor, limit)
  }

  documentLocation(documentId: string): Promise<{ kbId: string; documentId: string }> {
    return this.documentsService.documentLocation(documentId)
  }

  documentFile(kbId: string, documentId: string): Promise<{ path: string; name: string }> {
    return this.documentsService.documentFile(kbId, documentId)
  }

  deleteDocument(kbId: string, documentId: string): Promise<void> {
    return this.trashService.deleteDocument(kbId, documentId)
  }

  restoreDocument(kbId: string, documentId: string): Promise<void> {
    return this.trashService.restoreDocument(kbId, documentId)
  }

  purgeExpiredTrash(retentionMs?: number): Promise<{ documents: number; files: number }> {
    return this.trashService.purgeExpiredTrash(retentionMs)
  }

  uploadDocument(
    kbId: string,
    name: string,
    bytes: Buffer
  ): Promise<{
    document: KnowledgeDocumentSummary
    indexResult: DocumentIndexResult
    embeddedChunks: number
    embeddingError: string | null
  }> {
    return this.documentsService.uploadDocument(kbId, name, bytes)
  }

  consoleStats(): Promise<ConsoleStats> {
    return this.statsService.consoleStats()
  }

  knowledgeBaseStats(kbId: string): Promise<KnowledgeBaseStats> {
    return this.statsService.knowledgeBaseStats(kbId)
  }

  buildIndex(kbId: string, documentIds: string[], label?: string): Promise<IndexBuildResult> {
    return this.buildService.buildIndex(kbId, documentIds, label)
  }

  clearStaleBuildMarkers(): Promise<number> {
    return this.buildService.clearStaleBuildMarkers()
  }

  setCurrentIndexVersion(kbId: string, indexVersionId: string): Promise<void> {
    return this.buildService.setCurrentIndexVersion(kbId, indexVersionId)
  }

  search(
    kbId: string,
    query: string,
    topK: number | undefined,
    rewrite = true
  ): Promise<KnowledgeSearchResult> {
    return this.searchService.search(kbId, query, topK, rewrite)
  }
}
