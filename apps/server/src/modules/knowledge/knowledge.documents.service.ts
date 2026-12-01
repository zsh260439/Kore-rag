/**
 * 负责：文档列表 / 分块详情 / 原文件定位 / 上传即索引。
 * 不负责：索引版本编排（委托 knowledge.build.service）与统计聚合。
 * 被谁调用：knowledge.service（门面）。
 */
import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Pool } from 'pg'
import type { KnowledgeIndexBuilder } from '../retrieval/pg/index-builder.js'
import type {
  KnowledgeDocumentChunks,
  KnowledgeDocumentSummary
} from '@kore/share-type'
import { createEmbeddingPort } from '../llm/embedding/create-embedding-port.js'
import { indexDocumentFromSource, type DocumentIndexResult } from './ingestion/index.js'
import { KnowledgeNotFoundError } from './internal/knowledge.errors.js'
import {
  docCharCountSql,
  docChunkCountSql,
  docSourceKindSql,
  docStatusSql,
  mapDocSummary
} from './internal/knowledge.queries.js'
import {
  assertKbExists,
  extensionOf,
  knowledgeTables,
  resolveSourceFile,
  uploadRoot,
  type KnowledgeTables
} from './internal/knowledge.shared.js'
import type { KnowledgeBuildService } from './knowledge.build.service.js'

export interface KnowledgeDocumentsDeps {
  pool: Pool
  schema: string
  embeddings?: KnowledgeIndexBuilder
}

export class KnowledgeDocumentsService {
  private readonly tables: KnowledgeTables

  constructor(
    private readonly deps: KnowledgeDocumentsDeps,
    private readonly build: KnowledgeBuildService
  ) {
    this.tables = knowledgeTables(deps.schema)
  }

  async listDocuments(kbId: string): Promise<KnowledgeDocumentSummary[]> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    const result = await this.deps.pool.query(
      `SELECT d.id, d.knowledge_base_id, d.name, d.ext, d.created_at, d.updated_at,
              ${docStatusSql(this.tables)} AS status,
              ${docChunkCountSql(this.tables)} AS chunk_count,
              ${docCharCountSql(this.tables)} AS char_count,
              ${docSourceKindSql(this.tables)} AS source_kind
         FROM ${this.tables.doc} d
        WHERE d.knowledge_base_id = $1 AND d.deleted_at IS NULL
        ORDER BY d.created_at DESC, d.id DESC`,
      [kbId]
    )
    return (result.rows as Array<Record<string, unknown>>).map((row) => ({
      ...mapDocSummary(row),
      charCount: row.char_count === null ? null : Number(row.char_count),
      sourceKind: (row.source_kind as string | null) ?? null
    }))
  }

  /**
   * 文档详情分块：只读当前 manifest × 文档 active revision，按 (sequence, id) 游标推进。
   * token 数当前没有真实来源，返回 null 由 UI 显示「—」。
   */
  async documentChunks(
    kbId: string,
    documentId: string,
    cursor: { sequence: number; id: string } | null,
    limit: number
  ): Promise<KnowledgeDocumentChunks> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    const docResult = await this.deps.pool.query(
      `SELECT d.id, d.knowledge_base_id, d.name, d.ext, d.created_at, d.updated_at,
              d.active_revision_id,
              ${docStatusSql(this.tables)} AS status,
              d.source_path, d.size_bytes, r.source_hash,
              (SELECT name FROM ${this.tables.kb} WHERE id = d.knowledge_base_id) AS kb_name,
              ${docChunkCountSql(this.tables)} AS chunk_count
         FROM ${this.tables.doc} d
         LEFT JOIN ${this.tables.revision} r ON r.id = d.active_revision_id
        WHERE d.id = $1 AND d.knowledge_base_id = $2 AND d.deleted_at IS NULL`,
      [documentId, kbId]
    )
    if (docResult.rows.length === 0) throw new KnowledgeNotFoundError('文档不存在')
    const docRow = docResult.rows[0] as Record<string, unknown>
    const document = mapDocSummary(docRow)

    const ivResult = await this.deps.pool.query(
      `SELECT COALESCE(
                (SELECT building_index_version_id FROM ${this.tables.kb} WHERE id = $1),
                (SELECT current_index_version_id FROM ${this.tables.kb} WHERE id = $1),
                (SELECT id FROM ${this.tables.iv}
                  WHERE knowledge_base_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)
              ) AS id`,
      [kbId]
    )
    const ivId = (ivResult.rows[0] as Record<string, unknown>).id
    if (ivId === null || ivId === undefined) {
      return {
        document,
        currentIndexVersionId: null,
        chunks: [],
        totalChunks: 0,
        nextCursor: null,
        originalText: '',
        documentFacts: {
          fileName: document.name,
          fileType: document.ext,
          fileSizeBytes: docRow.size_bytes === null ? null : Number(docRow.size_bytes),
          updatedAt: document.updatedAt,
          contentHash: (docRow.source_hash as string | null) ?? null,
          fileAvailable: resolveSourceFile(docRow.source_path) !== null,
          sourceLabel: '本地',
          knowledgeBaseName: String(docRow.kb_name ?? kbId)
        }
      }
    }

    const page = await this.deps.pool.query(
      `SELECT c.id, c.sequence, c.page, c.section_path, c.content,
              c.primary_title, c.block_types, c.char_count, c.token_count,
              c.content_hash, c.source_kind
         FROM ${this.tables.chunk} c
        WHERE c.document_id = $1
          AND c.revision_id = $2
          AND c.index_version_id = $3
          AND ($4::int IS NULL OR (c.sequence, c.id) > ($4::int, $5::uuid))
        ORDER BY c.sequence, c.id
        LIMIT $6`,
      [
        documentId,
        docRow.active_revision_id,
        String(ivId),
        cursor?.sequence ?? null,
        cursor?.id ?? null,
        limit + 1
      ]
    )
    const rows = page.rows as Array<Record<string, unknown>>
    const visible = rows.slice(0, limit)
    const last = visible.at(-1)

    const original = await this.deps.pool.query(
      `SELECT c.content FROM ${this.tables.chunk} c
        WHERE c.document_id = $1
          AND c.revision_id = $2
          AND c.index_version_id = $3
        ORDER BY c.sequence, c.id`,
      [documentId, docRow.active_revision_id, String(ivId)]
    )
    return {
      document,
      currentIndexVersionId: String(ivId),
      chunks: visible.map((row) => ({
        id: String(row.id),
        sequence: Number(row.sequence),
        page: row.page === null ? null : Number(row.page),
        section: (row.section_path as string | null) ?? null,
        primaryTitle: (row.primary_title as string | null) ?? null,
        blockTypes: (row.block_types as string | null) ?? null,
        content: String(row.content),
        charCount: Number(row.char_count),
        tokenCount: row.token_count === null ? null : Number(row.token_count),
        contentHash: (row.content_hash as string | null) ?? null,
        sourceKind: (row.source_kind as string | null) ?? null
      })),
      totalChunks: document.chunkCount,
      originalText: (original.rows as Array<Record<string, unknown>>)
        .map((row) => String(row.content))
        .join('\n\n'),
      documentFacts: {
        fileName: document.name,
        fileType: document.ext,
        fileSizeBytes: docRow.size_bytes === null ? null : Number(docRow.size_bytes),
        updatedAt: document.updatedAt,
        contentHash: (docRow.source_hash as string | null) ?? null,
        fileAvailable: resolveSourceFile(docRow.source_path) !== null,
        sourceLabel: '本地',
        knowledgeBaseName: String(docRow.kb_name ?? kbId)
      },
      nextCursor:
        rows.length > limit && last !== undefined
          ? `${String(last.sequence)}:${String(last.id)}`
          : null
    }
  }

  /** 按文档 ID 反查所属库；链路追踪的 hit 只有 documentId，没有 kbId。 */
  async documentLocation(documentId: string): Promise<{ kbId: string; documentId: string }> {
    const result = await this.deps.pool.query(
      `SELECT id, knowledge_base_id FROM ${this.tables.doc} WHERE id = $1 AND deleted_at IS NULL`,
      [documentId]
    )
    const row = result.rows[0] as Record<string, unknown> | undefined
    if (row === undefined) throw new KnowledgeNotFoundError('文档不存在')
    return { kbId: String(row.knowledge_base_id), documentId: String(row.id) }
  }

  /** 原文件定位：只接受入库时记录的路径，且必须位于评测源文件根目录内。 */
  async documentFile(kbId: string, documentId: string): Promise<{ path: string; name: string }> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    const result = await this.deps.pool.query(
      `SELECT name, source_path FROM ${this.tables.doc}
        WHERE id = $1 AND knowledge_base_id = $2 AND deleted_at IS NULL`,
      [documentId, kbId]
    )
    if (result.rows.length === 0) throw new KnowledgeNotFoundError('文档不存在')
    const row = result.rows[0] as Record<string, unknown>
    if (row.source_path === null) throw new KnowledgeNotFoundError('原文件未落盘')
    const path = resolveSourceFile(row.source_path)
    if (path === null) throw new KnowledgeNotFoundError('原文件不存在')
    return { path, name: String(row.name) }
  }

  /**
   * 上传并立即索引：落盘 → 登记 → 解析切块 → 写 chunks。
   * 索引失败不吞掉：文档保留 failed 状态并把原因回给调用方，避免「已上传但永远搜不到」。
   */
  async uploadDocument(
    kbId: string,
    name: string,
    bytes: Buffer
  ): Promise<{
    document: KnowledgeDocumentSummary
    indexResult: DocumentIndexResult
    embeddedChunks: number
    embeddingError: string | null
  }> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    const id = randomUUID()
    const ext = extensionOf(name)
    const dir = join(uploadRoot(), kbId)
    mkdirSync(dir, { recursive: true })
    const filePath = join(dir, ext === null ? id : `${id}.${ext}`)
    writeFileSync(filePath, bytes)

    await this.deps.pool.query(
      // 解析前先登记：状态是「未就绪」，不能沿用 schema 默认值 indexed
      `INSERT INTO ${this.tables.doc} (id, knowledge_base_id, name, ext, status, size_bytes, source_path)
       VALUES ($1, $2, $3, $4, 'processing', $5, $6)`,
      [id, kbId, name, ext, bytes.length, filePath]
    )

    const chunkConfig = await this.build.chunkConfigFor(kbId)
    const indexVersionId = await this.build.ensureIndexVersion(kbId, chunkConfig)
    const parseOptions = await this.build.parseOptionsFor(kbId)
    const indexResult = await indexDocumentFromSource(
      this.deps.pool,
      this.deps.schema,
      { id, knowledgeBaseId: kbId, name, ext, sourcePath: filePath },
      indexVersionId,
      createEmbeddingPort().fingerprint,
      parseOptions,
      chunkConfig
    )
    if (indexResult.status === 'failed') {
      await this.deps.pool.query(
        `UPDATE ${this.tables.doc} SET status = 'failed', updated_at = now() WHERE id = $1`,
        [id]
      )
    }

    // 切块成功后补向量：连不上 provider 只记录原因，不回滚已入库的片段（BM25 仍可用）。
    let embeddedChunks = 0
    let embeddingError: string | null = null
    if (indexResult.status === 'indexed' && this.deps.embeddings !== undefined) {
      try {
        const embedded = await this.deps.embeddings.buildKnowledgeIndex({
          kbId,
          indexVersionId,
          documentIds: [id]
        })
        embeddedChunks = embedded.embedded
        if (embedded.embedded < embedded.total) {
          embeddingError = `向量只补齐 ${embedded.embedded}/${embedded.total} 块`
        }
      } catch (error) {
        embeddingError = error instanceof Error ? error.message : String(error)
      }
    } else if (indexResult.status === 'indexed') {
      embeddingError = '向量通道未接入'
    }

    const document = await this.documentSummary(kbId, id)
    return { document, indexResult, embeddedChunks, embeddingError }
  }

  /** 单篇摘要在当前 manifest 下的真实计数，供上传响应直接回读，避免前端二次查询。 */
  private async documentSummary(kbId: string, documentId: string): Promise<KnowledgeDocumentSummary> {
    const result = await this.deps.pool.query(
      `SELECT d.id, d.knowledge_base_id, d.name, d.ext, d.created_at, d.updated_at,
              ${docStatusSql(this.tables)} AS status,
              ${docChunkCountSql(this.tables)} AS chunk_count,
              ${docCharCountSql(this.tables)} AS char_count,
              ${docSourceKindSql(this.tables)} AS source_kind
         FROM ${this.tables.doc} d
        WHERE d.id = $1 AND d.knowledge_base_id = $2 AND d.deleted_at IS NULL`,
      [documentId, kbId]
    )
    const row = result.rows[0] as Record<string, unknown> | undefined
    if (row === undefined) throw new KnowledgeNotFoundError('文档不存在')
    return mapDocSummary(row)
  }
}
