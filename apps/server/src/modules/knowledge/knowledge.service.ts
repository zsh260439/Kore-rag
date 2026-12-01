import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import type { Pool } from 'pg'
import type { RetrievalPort } from '../retrieval/retrieval.types.js'
import type { RetrievalService } from '../retrieval/retrieval.service.js'
import type { KnowledgeIndexBuilder } from '../retrieval/pg/index-builder.js'
import { HARD_LIMITS } from '../retrieval/retrieval.constants.js'
import { createEmbeddingPort } from '../llm/embedding/create-embedding-port.js'
import {
  createDefaultParseOptions,
  createParseOptions,
  indexDocumentFromSource,
  normalizeChunkConfig,
  type DocumentIndexResult,
  type ParseKnowledgeDocumentOptions
} from './ingestion/index.js'
import { TRASH_RETENTION_MS } from './ingestion/knowledge-document.constants.js'
import { createEnvReader, createSettingsOcrEnv } from './ingestion/knowledge-ingestion-config.js'
import type {
  ChunkSizeStats,
  ConsoleStats,
  IndexVersionManifest,
  IndexVersionSummary,
  IndexBuildResult,
  IndexBuildFailure,
  KnowledgeBaseSummary,
  KnowledgeBaseStats,
  KnowledgeDocumentChunks,
  KnowledgeDocumentSummary,
  KnowledgeSearchResult,
  KnowledgeTrashDocument,
  RuntimeSettingsValues,
  StructureAwareChunkConfig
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

/** 原文件根目录：只接受落在这里的路径，避免把任意本地文件暴露成下载。 */
function sourceRoot(): string {
  return resolve(process.env.KORE_SOURCE_ROOT ?? 'C:/Users/123/Desktop/Kore-Rag/docs/eval/frozen')
}

/** 上传文件目录：与冻结评测集分开，避免重建脚本把用户上传的文件当评测语料清掉。 */
function uploadRoot(): string {
  return resolve(process.env.KORE_UPLOAD_ROOT ?? 'uploads')
}

/** 把入库路径解析成本地绝对路径；越界或非文件返回 null。 */
function resolveSourceFile(sourcePath: unknown): string | null {
  if (typeof sourcePath !== 'string') return null
  const path = resolve(sourcePath)
  const allowed = [sourceRoot(), uploadRoot()].some((root) => path === root || path.startsWith(root + sep))
  if (!allowed) return null
  try {
    return statSync(path).isFile() ? path : null
  } catch {
    return null
  }
}

/** 索引构建端口：由检索分区（A）暴露的公开构建 / 嵌入 API 接线；未注入时端点诚实返回待接。 */
export interface IndexBuilderPort {
  /** 对指定索引版本（缺省为当前版本）补向量、写清单并切换指针。 */
  buildIndex(kbId: string, documentIds: string[], indexVersionId?: string): Promise<IndexBuildResult>
}

export interface KnowledgeServiceDeps {
  pool: Pool
  schema: string
  builder?: IndexBuilderPort
  /** 命中测试复用检索分区的关键词通道；未注入时端点诚实返回待接。 */
  retrieval?: RetrievalPort
  /** 命中测试完整管线；注入后走双通道 + RRF + 重排，缺省回退关键词通道。 */
  hitTest?: Pick<RetrievalService, 'hitTest'>
  /** 上传后给新片段补向量；缺省时只写片段，向量通道对该文档为空。 */
  embeddings?: KnowledgeIndexBuilder
  /** 设置读取端口：切块参数必须来自用户当前生效的设置，而不是写死的默认值。 */
  settings?: SettingsReader
}

/** 只读设置值的最小端口：knowledge 只关心切块参数，不关心设置的版本与作用域细节。 */
export interface SettingsReader {
  readState(kbId: string | null): Promise<{ values: RuntimeSettingsValues }>
}

/** 解析抖动是单篇问题：同一篇最多尝试 3 次，仍失败才记入失败清单。 */
const INDEX_BUILD_MAX_ATTEMPTS = 3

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
              kb.current_index_version_id,
              GREATEST(
                kb.updated_at,
                (SELECT max(d.updated_at) FROM ${this.docTable} d
                  WHERE d.knowledge_base_id = kb.id),
                (SELECT max(iv.created_at) FROM ${this.ivTable} iv
                  WHERE iv.knowledge_base_id = kb.id)
              ) AS updated_at
         FROM ${this.kbTable} kb
        WHERE kb.status <> 'deleted'
        ORDER BY kb.created_at DESC, kb.id DESC`
    )
    return (result.rows as Array<Record<string, unknown>>).map(mapKbSummary)
  }

  async createKnowledgeBase(name: string, description: string | null): Promise<KnowledgeBaseSummary> {
    const id = randomUUID()
    const result = await this.deps.pool.query(
      `INSERT INTO ${this.kbTable} (id, name, description, status) VALUES ($1, $2, $3, 'active')
       RETURNING id, name, description, status, current_index_version_id, created_at, updated_at`,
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
       RETURNING id, name, description, status, current_index_version_id, created_at, updated_at`,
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
      `SELECT d.id, d.knowledge_base_id, d.name, d.ext, d.created_at, d.updated_at,
              ${this.docStatusSql()} AS status,
              ${this.docChunkCountSql()} AS chunk_count,
              ${this.docCharCountSql()} AS char_count,
              ${this.docSourceKindSql()} AS source_kind
         FROM ${this.docTable} d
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

  /** 回收站：软删除的文档，按删除时间倒序。 */
  async listTrash(kbId: string): Promise<KnowledgeTrashDocument[]> {
    await this.assertKbExists(kbId)
    const result = await this.deps.pool.query(
      `SELECT d.id, d.knowledge_base_id, d.name, d.ext, d.status, d.deleted_at,
              (SELECT count(*)::int
                 FROM ${this.chunkTable} c
                WHERE c.document_id = d.id
                  AND c.revision_id = d.active_revision_id
                  AND c.index_version_id = COALESCE(
                    (SELECT kb.current_index_version_id FROM ${this.kbTable} kb
                      WHERE kb.id = d.knowledge_base_id),
                    (SELECT iv.id FROM ${this.ivTable} iv
                      WHERE iv.knowledge_base_id = d.knowledge_base_id
                      ORDER BY iv.created_at DESC, iv.id DESC
                      LIMIT 1)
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
    await this.assertKbExists(kbId)
    const docResult = await this.deps.pool.query(
      `SELECT d.id, d.knowledge_base_id, d.name, d.ext, d.created_at, d.updated_at,
              d.active_revision_id,
              ${this.docStatusSql()} AS status,
              d.source_path, d.size_bytes, r.source_hash,
              (SELECT name FROM ${this.kbTable} WHERE id = d.knowledge_base_id) AS kb_name,
              ${this.docChunkCountSql()} AS chunk_count
         FROM ${this.docTable} d
         LEFT JOIN ${this.deps.schema}.knowledge_document_revisions r ON r.id = d.active_revision_id
        WHERE d.id = $1 AND d.knowledge_base_id = $2 AND d.deleted_at IS NULL`,
      [documentId, kbId]
    )
    if (docResult.rows.length === 0) throw new KnowledgeNotFoundError('文档不存在')
    const docRow = docResult.rows[0] as Record<string, unknown>
    const document = mapDocSummary(docRow)

    const ivResult = await this.deps.pool.query(
      `SELECT COALESCE(
                (SELECT current_index_version_id FROM ${this.kbTable} WHERE id = $1),
                (SELECT id FROM ${this.ivTable}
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
         FROM ${this.chunkTable} c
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
      `SELECT c.content FROM ${this.chunkTable} c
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
      `SELECT id, knowledge_base_id FROM ${this.docTable} WHERE id = $1 AND deleted_at IS NULL`,
      [documentId]
    )
    const row = result.rows[0] as Record<string, unknown> | undefined
    if (row === undefined) throw new KnowledgeNotFoundError('文档不存在')
    return { kbId: String(row.knowledge_base_id), documentId: String(row.id) }
  }

  /** 原文件定位：只接受入库时记录的路径，且必须位于评测源文件根目录内。 */
  async documentFile(kbId: string, documentId: string): Promise<{ path: string; name: string }> {
    await this.assertKbExists(kbId)
    const result = await this.deps.pool.query(
      `SELECT name, source_path FROM ${this.docTable}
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
   * 回收站到期清理：删掉超过保留期的软删文档，连同片段、修订、版本绑定与磁盘原文件。
   * 多表删除放在同一事务里，避免中途失败留下既恢复不了又删不掉的半删文档。
   */
  async purgeExpiredTrash(
    retentionMs: number = TRASH_RETENTION_MS
  ): Promise<{ documents: number; files: number }> {
    const client = await this.deps.pool.connect()
    let expired: Array<{ id: string; source_path: string | null }> = []
    try {
      await client.query('BEGIN')
      const result = await client.query(
        `SELECT id, source_path FROM ${this.docTable}
          WHERE deleted_at IS NOT NULL
            AND deleted_at < now() - ($1::double precision * interval '1 millisecond')
          FOR UPDATE`,
        [retentionMs]
      )
      expired = result.rows as Array<{ id: string; source_path: string | null }>
      if (expired.length > 0) {
        const ids = expired.map((row) => row.id)
        await client.query(
          `DELETE FROM ${this.deps.schema}.index_version_items WHERE document_id = ANY($1::uuid[])`,
          [ids]
        )
        await client.query(`DELETE FROM ${this.chunkTable} WHERE document_id = ANY($1::uuid[])`, [ids])
        // documents.active_revision_id 引用修订表，必须先清指针再删修订
        await client.query(
          `UPDATE ${this.docTable} SET active_revision_id = NULL WHERE id = ANY($1::uuid[])`,
          [ids]
        )
        await client.query(
          `DELETE FROM ${this.deps.schema}.knowledge_document_revisions WHERE document_id = ANY($1::uuid[])`,
          [ids]
        )
        await client.query(`DELETE FROM ${this.docTable} WHERE id = ANY($1::uuid[])`, [ids])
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

  /**
   * 命中测试：只跑关键词通道，限定该 KB 最近索引版本与未删除文档。
   * 不写库、不改状态；无索引版本时返回空命中，不伪造分数。
   */
  async search(
    kbId: string,
    query: string,
    topK: number | undefined,
    rewrite = true
  ): Promise<KnowledgeSearchResult> {
    await this.assertKbExists(kbId)
    if (this.deps.hitTest === undefined && this.deps.retrieval === undefined) {
      throw new IndexBuilderPendingError('检索端口未接入')
    }
    const limit = topK ?? (await this.previewTopK(kbId))
    const ivResult = await this.deps.pool.query(
      `SELECT COALESCE(
                (SELECT current_index_version_id FROM ${this.kbTable} WHERE id = $1),
                (SELECT id FROM ${this.ivTable}
                  WHERE knowledge_base_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)
              ) AS id`,
      [kbId]
    )
    const ivId = (ivResult.rows[0] as Record<string, unknown>).id
    if (ivId === null || ivId === undefined) return { query, hits: [], debug: null }
    const indexVersionId = String(ivId)

    if (this.deps.hitTest !== undefined) {
      const result = await this.deps.hitTest.hitTest({
        query,
        kbIds: [kbId],
        indexVersions: [indexVersionId],
        topK: limit,
        rewrite,
        // fixed-plan 的 rewrite 字段不参与执行；真正控制查询分析的是这个开关。
        config: { queryAnalysisEnabled: rewrite }
      })
      return {
        query,
        hits: result.candidates.map((candidate) => ({
          chunkId: candidate.chunkId,
          documentId: candidate.documentId,
          documentName: candidate.documentName,
          section: candidate.section,
          page: candidate.page,
          content: candidate.content,
          score: candidate.evidenceScore,
          scoreDetail: {
            bm25: candidate.bm25Score,
            vector: candidate.vectorScore,
            rrf: candidate.rrfScore,
            ce: candidate.ceScore
          },
          bm25Score: candidate.bm25Score ?? 0,
          sectionPath: candidate.section,
          kept: candidate.kept,
          dropReason: candidate.drop
        })),
        debug: {
          candidateCount: result.candidateCount,
          recalled: result.recalled,
          kept: result.kept,
          drops: result.drops,
          ms: result.ms
        }
      }
    }

    if (this.deps.retrieval === undefined) throw new IndexBuilderPendingError('检索端口未接入')
    const rows = await this.deps.retrieval.bm25({
      query,
      kbIds: [kbId],
      documentIds: [],
      indexVersions: [indexVersionId],
      limit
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
      })),
      debug: null
    }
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
    await this.assertKbExists(kbId)
    const id = randomUUID()
    const ext = extensionOf(name)
    const dir = join(uploadRoot(), kbId)
    mkdirSync(dir, { recursive: true })
    const filePath = join(dir, ext === null ? id : `${id}.${ext}`)
    writeFileSync(filePath, bytes)

    await this.deps.pool.query(
      // 解析前先登记：状态是「未就绪」，不能沿用 schema 默认值 indexed
      `INSERT INTO ${this.docTable} (id, knowledge_base_id, name, ext, status, size_bytes, source_path)
       VALUES ($1, $2, $3, $4, 'processing', $5, $6)`,
      [id, kbId, name, ext, bytes.length, filePath]
    )

    const chunkConfig = await this.chunkConfigFor(kbId)
    const indexVersionId = await this.ensureIndexVersion(kbId, chunkConfig)
    const parseOptions = await this.parseOptionsFor(kbId)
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
        `UPDATE ${this.docTable} SET status = 'failed', updated_at = now() WHERE id = $1`,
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
              ${this.docStatusSql()} AS status,
              ${this.docChunkCountSql()} AS chunk_count,
              ${this.docCharCountSql()} AS char_count,
              ${this.docSourceKindSql()} AS source_kind
         FROM ${this.docTable} d
        WHERE d.id = $1 AND d.knowledge_base_id = $2 AND d.deleted_at IS NULL`,
      [documentId, kbId]
    )
    const row = result.rows[0] as Record<string, unknown> | undefined
    if (row === undefined) throw new KnowledgeNotFoundError('文档不存在')
    return mapDocSummary(row)
  }

  /**
   * 当前生效的切块参数：全局设置 + 单库 override 合并后的值。
   * 未注入设置端口时退回默认配置（脚本与单测路径），不假装读过设置。
   */
  private async chunkConfigFor(kbId: string): Promise<StructureAwareChunkConfig> {
    if (this.deps.settings === undefined) return normalizeChunkConfig(null)
    const { values } = await this.deps.settings.readState(kbId)
    return normalizeChunkConfig({
      targetChars: values['chunk.targetChars'],
      maxChars: values['chunk.maxChars'],
      minChars: values['chunk.minChars'],
      overlapChars: values['chunk.overlapChars']
    })
  }

  /**
   * 解析选项按 KB 的当前设置构造：OCR 开关 / 地址 / 模型以设置页为准，
   * 设置里没写的地址与模型回落到环境；API Key 仍只读环境，不进设置库。
   */
  private async parseOptionsFor(kbId: string): Promise<ParseKnowledgeDocumentOptions> {
    if (this.deps.settings === undefined) return createDefaultParseOptions()
    const { values } = await this.deps.settings.readState(kbId)
    return createParseOptions(createSettingsOcrEnv(createEnvReader(), values))
  }

  /** 命中测试的默认条数取当前生效设置（retrieval.previewTopK）；未接设置端口时用 10。 */
  private async previewTopK(kbId: string): Promise<number> {
    if (this.deps.settings === undefined) return 10
    const { values } = await this.deps.settings.readState(kbId)
    const value = Number(values['retrieval.previewTopK'])
    return Number.isFinite(value) && value > 0
      ? Math.min(Math.floor(value), HARD_LIMITS.topK)
      : HARD_LIMITS.topK
  }

  /** 上传前确保 KB 有可用索引版本：没有就新建 v{n} 并把 manifest 写成真实解析 / 切块配置。 */
  private async ensureIndexVersion(
    kbId: string,
    chunkConfig: StructureAwareChunkConfig
  ): Promise<string> {
    const pointer = await this.deps.pool.query(
      `SELECT COALESCE(
                (SELECT current_index_version_id FROM ${this.kbTable} WHERE id = $1),
                (SELECT id FROM ${this.ivTable}
                  WHERE knowledge_base_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)
              ) AS id`,
      [kbId]
    )
    const existing = (pointer.rows[0] as Record<string, unknown>).id
    if (existing !== null && existing !== undefined) return String(existing)

    const id = randomUUID()
    const countResult = await this.deps.pool.query(
      `SELECT count(*)::int AS n FROM ${this.ivTable} WHERE knowledge_base_id = $1`,
      [kbId]
    )
    const embedding = createEmbeddingPort()
    await this.deps.pool.query(
      `INSERT INTO ${this.ivTable}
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
      `UPDATE ${this.kbTable} SET current_index_version_id = $2, updated_at = now() WHERE id = $1`,
      [kbId, id]
    )
    return id
  }

  async consoleStats(): Promise<ConsoleStats> {
    // 已软删 KB 的数据不再计入总览，否则删库后总数不降，和列表口径打架。
    const liveKb = `knowledge_base_id IN (SELECT id FROM ${this.kbTable} WHERE status <> 'deleted')`
    const [kb, docs, chunks, iv, buckets] = await Promise.all([
      this.countRow(this.kbTable, "status <> 'deleted'"),
      this.countRow(this.docTable, `deleted_at IS NULL AND ${liveKb}`),
      this.activeManifestChunkCount(),
      this.countRow(this.ivTable, liveKb),
      this.statusBuckets(`d.deleted_at IS NULL AND d.${liveKb}`)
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
    const [documents, deleted, chunks, indexVersions, readyAgg, chunkSize, pointer] = await Promise.all([
      this.countRow(this.docTable, 'knowledge_base_id = $1 AND deleted_at IS NULL', [kbId]),
      this.countRow(this.docTable, 'knowledge_base_id = $1 AND deleted_at IS NOT NULL', [kbId]),
      this.activeManifestChunkCount('c.knowledge_base_id = $1', [kbId]),
      this.listIndexVersions(kbId),
      this.readyDocChunkAggregate(kbId),
      this.chunkSizeStats(kbId),
      this.deps.pool.query(
        `SELECT current_index_version_id FROM ${this.kbTable} WHERE id = $1`,
        [kbId]
      )
    ])
    // 状态桶只统计未删除文档，否则软删除文档会把「就绪」计数虚高。
    const buckets = await this.statusBuckets('d.knowledge_base_id = $1 AND d.deleted_at IS NULL', [kbId])
    const currentIndexVersionId = (
      pointer.rows[0] as { current_index_version_id: string | null }
    ).current_index_version_id
    return {
      kbId,
      documentCount: documents,
      chunkCount: chunks,
      indexVersionCount: indexVersions.length,
      documents: { ...buckets, deleted },
      indexVersions,
      averageChunks: readyAgg.docs === 0 ? null : round1(readyAgg.chunks / readyAgg.docs),
      readyPercent: documents === 0 ? null : round1((buckets.indexed / documents) * 100),
      chunkSize,
      currentIndexVersionId
    }
  }

  /** 当前 manifest 的 chunk 字符数分布；没有片段时返回 null，由 UI 显示「—」。 */
  private async chunkSizeStats(kbId: string): Promise<ChunkSizeStats | null> {
    const result = await this.deps.pool.query(
      `WITH scope AS (
         SELECT c.char_count
           FROM ${this.chunkTable} c
           JOIN ${this.docTable} d ON d.id = c.document_id
           JOIN ${this.kbTable} kb ON kb.id = c.knowledge_base_id
          WHERE c.knowledge_base_id = $1
            AND d.deleted_at IS NULL
            AND c.revision_id = d.active_revision_id
            AND c.index_version_id = COALESCE(
              kb.building_index_version_id,
              kb.current_index_version_id,
              (SELECT iv.id FROM ${this.ivTable} iv
                WHERE iv.knowledge_base_id = $1
                ORDER BY iv.created_at DESC, iv.id DESC
                LIMIT 1)
            )
       )
       SELECT count(*)::int AS n,
              COALESCE(round(avg(char_count))::int, 0) AS avg,
              COALESCE(min(char_count), 0)::int AS min,
              COALESCE(max(char_count), 0)::int AS max,
              COALESCE(round(percentile_cont(0.5) WITHIN GROUP (ORDER BY char_count))::int, 0) AS median,
              count(*) FILTER (WHERE char_count < 300)::int AS b0,
              count(*) FILTER (WHERE char_count >= 300 AND char_count < 600)::int AS b1,
              count(*) FILTER (WHERE char_count >= 600 AND char_count < 1000)::int AS b2,
              count(*) FILTER (WHERE char_count >= 1000 AND char_count < 1400)::int AS b3,
              count(*) FILTER (WHERE char_count >= 1400 AND char_count < 1800)::int AS b4,
              count(*) FILTER (WHERE char_count >= 1800)::int AS b5
         FROM scope`,
      [kbId]
    )
    const row = result.rows[0] as Record<string, unknown>
    const count = Number(row.n)
    if (count === 0) return null
    return {
      count,
      avg: Number(row.avg),
      min: Number(row.min),
      max: Number(row.max),
      median: Number(row.median),
      buckets: [
        { label: '0–300', from: 0, to: 300, count: Number(row.b0) },
        { label: '300–600', from: 300, to: 600, count: Number(row.b1) },
        { label: '600–1000', from: 600, to: 1000, count: Number(row.b2) },
        { label: '1000–1400', from: 1000, to: 1400, count: Number(row.b3) },
        { label: '1400–1800', from: 1400, to: 1800, count: Number(row.b4) },
        { label: '1800+', from: 1800, to: null, count: Number(row.b5) }
      ]
    }
  }

  /**
   * 重建索引：按当前生效的切块参数重新解析切片，再补齐向量。
   * 只改向量而不重切，会让「改了设置再重建」永远看不到变化，因此这里必须重切。
   * 传 label 时新建一个索引版本（整库重建）并切过去；不传则原地重建当前版本。
   */
  async buildIndex(
    kbId: string,
    documentIds: string[],
    label?: string
  ): Promise<IndexBuildResult> {
    await this.assertKbExists(kbId)
    if (this.deps.builder === undefined) throw new IndexBuilderPendingError()

    const chunkConfig = await this.chunkConfigFor(kbId)
    const previousIndexVersionId =
      label === undefined ? null : await this.currentIndexVersionId(kbId)
    const indexVersionId =
      label === undefined
        ? await this.ensureIndexVersion(kbId, chunkConfig)
        : await this.createIndexVersion(kbId, label, chunkConfig)

    // 重建一开始就把受影响文档标成待切分：其他页面/重新进入时能看到队列，
    // 每开始一篇再切成处理中，切完由索引器写成已索引。
    await this.deps.pool.query(
      `UPDATE ${this.kbTable} SET building_index_version_id = $2, updated_at = now() WHERE id = $1`,
      [kbId, indexVersionId]
    )
    const targetIds = await this.markDocumentsPending(kbId, documentIds)
    try {
      const failures = await this.reindexInto(
        kbId,
        indexVersionId,
        label === undefined ? documentIds : [],
        chunkConfig
      )
      if (label === undefined) {
        // 只有整库重建才代表这一版的实际参数；单篇重建改动不了其余文档，写 manifest 会变成假描述。
        if (documentIds.length === 0) {
          await this.deps.pool.query(
            `UPDATE ${this.ivTable} SET chunk_size = $2, chunk_overlap = $3 WHERE id = $1`,
            [indexVersionId, chunkConfig.targetChars, chunkConfig.overlapChars]
          )
        }
      } else if (previousIndexVersionId !== null) {
        // 解析失败的文档沿用旧版本片段，保证新版本对整库仍然完整
        for (const failure of failures) {
          await this.carryOverDocument(failure.documentId, previousIndexVersionId, indexVersionId)
        }
      }

      const built = await this.deps.builder.buildIndex(
        kbId,
        label === undefined ? documentIds : [],
        label === undefined ? undefined : indexVersionId
      )
      return {
        ...built,
        status: built.status === 'failed' ? 'failed' : failures.length > 0 ? 'partial' : 'ready',
        failedDocuments: failures
      }
    } finally {
      // 成功、部分失败或抛错都要落回真实状态，不能把文档永久挂在「待切分/处理中」
      try {
        await this.settleDocumentStatus(indexVersionId, targetIds)
      } finally {
        await this.deps.pool.query(
          `UPDATE ${this.kbTable} SET building_index_version_id = NULL, updated_at = now()
            WHERE id = $1 AND building_index_version_id = $2`,
          [kbId, indexVersionId]
        )
      }
    }
  }

  /** 启动时清掉上次异常退出留下的构建标记，避免统计口径停在半成品版本。 */
  async clearStaleBuildMarkers(): Promise<number> {
    const result = await this.deps.pool.query(
      `UPDATE ${this.kbTable} SET building_index_version_id = NULL, updated_at = now()
        WHERE building_index_version_id IS NOT NULL`
    )
    return result.rowCount ?? 0
  }

  /** 把本次重建涉及的未删除文档标成 pending，返回受影响的 ID；documentIds 为空表示整库。 */
  private async markDocumentsPending(kbId: string, documentIds: string[]): Promise<string[]> {
    const result = await this.deps.pool.query(
      `UPDATE ${this.docTable} d
          SET status = 'pending', updated_at = now()
        WHERE d.knowledge_base_id = $1 AND d.deleted_at IS NULL
          AND (cardinality($2::uuid[]) = 0 OR d.id = ANY($2::uuid[]))
        RETURNING d.id`,
      [kbId, documentIds]
    )
    return (result.rows as Array<{ id: string }>).map((row) => row.id)
  }

  /** 重建结束后按真实片段回填状态：新版本或当前版本有片段才算已索引，否则算失败。 */
  private async settleDocumentStatus(indexVersionId: string, documentIds: string[]): Promise<void> {
    if (documentIds.length === 0) return
    await this.deps.pool.query(
      `UPDATE ${this.docTable} d
          SET status = CASE
                WHEN EXISTS (
                  SELECT 1 FROM ${this.chunkTable} c
                   WHERE c.document_id = d.id
                     AND c.index_version_id = $2
                     AND c.revision_id = d.active_revision_id
                ) THEN 'indexed'
                WHEN EXISTS (
                  SELECT 1 FROM ${this.chunkTable} c2
                   WHERE c2.document_id = d.id
                     AND c2.revision_id = d.active_revision_id
                     AND c2.index_version_id = COALESCE(
                       (SELECT kb.current_index_version_id FROM ${this.kbTable} kb
                         WHERE kb.id = d.knowledge_base_id),
                       (SELECT iv.id FROM ${this.ivTable} iv
                         WHERE iv.knowledge_base_id = d.knowledge_base_id
                         ORDER BY iv.created_at DESC, iv.id DESC
                         LIMIT 1)
                     )
                ) THEN 'indexed'
                ELSE 'failed'
              END,
              updated_at = now()
        WHERE d.id = ANY($1::uuid[])
          AND d.status IN ('pending', 'processing')`,
      [documentIds, indexVersionId]
    )
  }

  /** 当前索引版本；没有则返回 null（新建的第一个版本没有可继承的来源）。 */
  private async currentIndexVersionId(kbId: string): Promise<string | null> {
    const result = await this.deps.pool.query(
      `SELECT COALESCE(
                (SELECT current_index_version_id FROM ${this.kbTable} WHERE id = $1),
                (SELECT id FROM ${this.ivTable}
                  WHERE knowledge_base_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)
              ) AS id`,
      [kbId]
    )
    const id = (result.rows[0] as Record<string, unknown>).id
    return id === null || id === undefined ? null : String(id)
  }

  /** 按当前生效设置重切指定文档（documentIds 为空表示整库）。 */
  private async reindexInto(
    kbId: string,
    indexVersionId: string,
    documentIds: string[],
    chunkConfig: StructureAwareChunkConfig
  ): Promise<IndexBuildFailure[]> {
    const docsResult = await this.deps.pool.query(
      `SELECT id, name, ext, source_path
         FROM ${this.docTable}
        WHERE knowledge_base_id = $1 AND deleted_at IS NULL
          AND (cardinality($2::uuid[]) = 0 OR id = ANY($2::uuid[]))
        ORDER BY name`,
      [kbId, documentIds]
    )
    const fingerprint = createEmbeddingPort().fingerprint
    const parseOptions = await this.parseOptionsFor(kbId)
    const failures: IndexBuildFailure[] = []
    for (const row of docsResult.rows as Array<Record<string, unknown>>) {
      const document = {
        id: String(row.id),
        knowledgeBaseId: kbId,
        name: String(row.name),
        ext: (row.ext as string | null) ?? null,
        sourcePath: (row.source_path as string | null) ?? null
      }
      // 轮到这个文档才从「待切分」切到「处理中」，列表能看出当前正在切哪一篇
      await this.deps.pool.query(
        `UPDATE ${this.docTable} SET status = 'processing', updated_at = now() WHERE id = $1`,
        [document.id]
      )
      const indexOnce = () =>
        indexDocumentFromSource(
          this.deps.pool,
          this.deps.schema,
          document,
          indexVersionId,
          fingerprint,
          parseOptions,
          chunkConfig
        )
      // 只重试失败的那一篇：解析抖动是单篇问题，没必要整库重来
      let result = await indexOnce()
      let attempts = 1
      while (result.status !== 'indexed' && attempts < INDEX_BUILD_MAX_ATTEMPTS) {
        attempts += 1
        result = await indexOnce()
      }
      if (result.status !== 'indexed') {
        failures.push({
          documentId: document.id,
          name: document.name,
          reason: result.reason ?? 'unknown',
          attempts
        })
      }
    }
    return failures
  }

  /**
   * 新建版本时某篇解析失败：把它在旧版本里的片段原样复制到新版本。
   * 不复制的话，新版本会静默少几篇文档，切过去后这些文档显示「0 块/处理中」，看起来像被别的文档连累了。
   */
  private async carryOverDocument(
    documentId: string,
    fromIndexVersionId: string,
    toIndexVersionId: string
  ): Promise<void> {
    const client = await this.deps.pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(
        `INSERT INTO ${this.chunkTable}
           (id, document_id, revision_id, index_version_id, knowledge_base_id, document_name, ext, page,
            section_path, content, document_role, tags, embedding, created_at, sequence,
            primary_title, block_types, char_count, token_count, content_hash, source_kind)
         SELECT gen_random_uuid(), c.document_id, c.revision_id, $3, c.knowledge_base_id, c.document_name,
                c.ext, c.page, c.section_path, c.content, c.document_role, c.tags, c.embedding,
                c.created_at, c.sequence, c.primary_title, c.block_types, c.char_count, c.token_count,
                c.content_hash, c.source_kind
           FROM ${this.chunkTable} c
          WHERE c.document_id = $1 AND c.index_version_id = $2`,
        [documentId, fromIndexVersionId, toIndexVersionId]
      )
      await client.query(
        `INSERT INTO ${this.deps.schema}.index_version_items (index_version_id, document_id, revision_id)
         SELECT $3, $1, revision_id
           FROM ${this.deps.schema}.index_version_items
          WHERE index_version_id = $2 AND document_id = $1
         ON CONFLICT (index_version_id, document_id)
         DO UPDATE SET revision_id = EXCLUDED.revision_id`,
        [documentId, fromIndexVersionId, toIndexVersionId]
      )
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  /** 新建索引版本行：manifest 按本次真实使用的切块参数与当前向量模型写入。 */
  private async createIndexVersion(
    kbId: string,
    label: string,
    chunkConfig: StructureAwareChunkConfig
  ): Promise<string> {
    const id = randomUUID()
    const embedding = createEmbeddingPort()
    await this.deps.pool.query(
      `INSERT INTO ${this.ivTable}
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
    await this.assertKbExists(kbId)
    const client = await this.deps.pool.connect()
    try {
      await client.query('BEGIN')
      const result = await client.query(
        `UPDATE ${this.kbTable}
            SET current_index_version_id = $2, updated_at = now()
          WHERE id = $1
            AND EXISTS (SELECT 1 FROM ${this.ivTable} iv
                         WHERE iv.id = $2 AND iv.knowledge_base_id = $1)`,
        [kbId, indexVersionId]
      )
      if (result.rowCount === 0) {
        await client.query('ROLLBACK')
        throw new KnowledgeNotFoundError('索引版本不存在')
      }
      // 文档的 active revision 跟着版本走，否则切回历史版本后列表读到的是另一个版本的片段。
      await client.query(
        `UPDATE ${this.docTable} d
            SET active_revision_id = i.revision_id
           FROM ${this.deps.schema}.index_version_items i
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

  private async assertKbExists(kbId: string): Promise<void> {
    const result = await this.deps.pool.query(`SELECT id FROM ${this.kbTable} WHERE id = $1 AND status <> 'deleted'`, [kbId])
    if (result.rows.length === 0) throw new KnowledgeNotFoundError()
  }

  /** ready 文档在其当前 manifest 下的 chunk 总数与文档数；无 ready 文档时平均值为 null。 */
  private async readyDocChunkAggregate(kbId: string): Promise<{ docs: number; chunks: number }> {
    const result = await this.deps.pool.query(
      `SELECT count(DISTINCT d.id)::int AS docs, count(c.id)::int AS chunks
         FROM ${this.docTable} d
         LEFT JOIN ${this.chunkTable} c
           ON c.document_id = d.id
          AND c.revision_id = d.active_revision_id
          AND c.index_version_id = COALESCE(
            (SELECT COALESCE(kb.building_index_version_id, kb.current_index_version_id)
               FROM ${this.kbTable} kb
              WHERE kb.id = d.knowledge_base_id),
            (SELECT iv.id FROM ${this.ivTable} iv
              WHERE iv.knowledge_base_id = d.knowledge_base_id
              ORDER BY iv.created_at DESC, iv.id DESC
              LIMIT 1)
          )
        WHERE d.knowledge_base_id = $1 AND d.deleted_at IS NULL AND ${this.docStatusSql()} = 'indexed'`,
      [kbId]
    )
    const row = result.rows[0] as Record<string, unknown>
    return { docs: Number(row.docs), chunks: Number(row.chunks) }
  }

  /**
   * 文档在当前 manifest（KB 当前版本 × active revision）下的真实片段数。
   * 列表、统计、详情三处必须同一口径，否则会出现「已索引 0 块」这类自相矛盾的状态。
   */
  private docChunkCountSql(): string {
    return `(SELECT count(*)::int
               FROM ${this.chunkTable} c
              WHERE c.document_id = d.id
                AND c.revision_id = d.active_revision_id
                AND c.index_version_id = COALESCE(
                  (SELECT COALESCE(kb.building_index_version_id, kb.current_index_version_id)
                     FROM ${this.kbTable} kb
                    WHERE kb.id = d.knowledge_base_id),
                  (SELECT iv.id FROM ${this.ivTable} iv
                    WHERE iv.knowledge_base_id = d.knowledge_base_id
                    ORDER BY iv.created_at DESC, iv.id DESC
                    LIMIT 1)
                ))`
  }

  /**
   * 对外状态由真实片段数派生：只有「当前 manifest 下确有片段」才算已索引。
   * failed 是显式失败，保留；其余 0 片段一律视为处理中（已登记但还不可检索）。
   * 依据：v4 基准里 0 块文档就是 processing 状态，且这样统计桶之和恒等于文档总数。
   */
  private docStatusSql(): string {
    return `CASE
              WHEN d.status = 'failed' THEN 'failed'
              WHEN d.status = 'pending' THEN 'pending'
              WHEN d.status = 'processing' THEN 'processing'
              WHEN ${this.docChunkCountSql()} > 0 THEN 'indexed'
              ELSE 'processing'
            END`
  }

  /**
   * 当前 manifest 下的字数合计。0 片段返回 null 而不是 0——「没有内容」与「0 字」
   * 是两件事，前者应显示「—」。单位是字符数（char_count 原始单位），不是字节。
   */
  private docCharCountSql(): string {
    return `(SELECT CASE WHEN count(*) = 0 THEN NULL ELSE sum(c.char_count)::int END
               FROM ${this.chunkTable} c
              WHERE c.document_id = d.id
                AND c.revision_id = d.active_revision_id
                AND c.index_version_id = COALESCE(
                  (SELECT COALESCE(kb.building_index_version_id, kb.current_index_version_id)
                     FROM ${this.kbTable} kb
                    WHERE kb.id = d.knowledge_base_id),
                  (SELECT iv.id FROM ${this.ivTable} iv
                    WHERE iv.knowledge_base_id = d.knowledge_base_id
                    ORDER BY iv.created_at DESC, iv.id DESC
                    LIMIT 1)
                ))`
  }

  /**
   * 当前 manifest 下的来源类型。同一文档混了多种来源时返回 null——
   * 挑其中一种展示等于替用户做了不成立的归纳。
   */
  private docSourceKindSql(): string {
    return `(SELECT CASE WHEN count(DISTINCT c.source_kind) = 1 THEN min(c.source_kind) END
               FROM ${this.chunkTable} c
              WHERE c.document_id = d.id
                AND c.revision_id = d.active_revision_id
                AND c.index_version_id = COALESCE(
                  (SELECT COALESCE(kb.building_index_version_id, kb.current_index_version_id)
                     FROM ${this.kbTable} kb
                    WHERE kb.id = d.knowledge_base_id),
                  (SELECT iv.id FROM ${this.ivTable} iv
                    WHERE iv.knowledge_base_id = d.knowledge_base_id
                    ORDER BY iv.created_at DESC, iv.id DESC
                    LIMIT 1)
                ))`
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
          AND c.index_version_id = COALESCE(
            kb.current_index_version_id,
            (SELECT iv.id FROM ${this.ivTable} iv
              WHERE iv.knowledge_base_id = c.knowledge_base_id
              ORDER BY iv.created_at DESC, iv.id DESC
              LIMIT 1)
          )
          AND ${where}`,
      params
    )
    return Number((result.rows[0] as Record<string, unknown>).n)
  }

  /** 文档状态分桶：状态取自 docStatusSql，保证三桶之和恒等于文档总数。 */
  private async statusBuckets(where: string, params: string[] = []): Promise<StatusBucket> {
    const result = await this.deps.pool.query(
      `SELECT ${this.docStatusSql()} AS status, count(*)::int AS n
         FROM ${this.docTable} d
        WHERE ${where}
        GROUP BY 1`,
      params
    )
    const buckets: StatusBucket = { indexed: 0, processing: 0, failed: 0 }
    for (const row of result.rows as Array<Record<string, unknown>>) {
      const status = String(row.status)
      if (status === 'indexed') buckets.indexed = Number(row.n)
      else if (status === 'processing' || status === 'pending') buckets.processing += Number(row.n)
      else if (status === 'failed') buckets.failed = Number(row.n)
    }
    return buckets
  }

  private async listIndexVersions(kbId: string): Promise<IndexVersionSummary[]> {
    // 保留最近 5 个：详情页标签承诺了上限，这里必须真的裁剪；对外仍按创建时间升序返回。
    const result = await this.deps.pool.query(
      `SELECT iv.* FROM (
         SELECT iv.id, iv.label, iv.created_at,
                iv.parser, iv.chunk_strategy, iv.chunk_size, iv.chunk_overlap,
                iv.embedding_model, iv.embedding_dimensions, iv.distance_metric,
                (SELECT count(DISTINCT c.document_id)::int FROM ${this.chunkTable} c WHERE c.index_version_id = iv.id) AS document_count,
                (SELECT count(*)::int FROM ${this.chunkTable} c WHERE c.index_version_id = iv.id) AS chunk_count
           FROM ${this.ivTable} iv
          WHERE iv.knowledge_base_id = $1
          ORDER BY iv.created_at DESC, iv.id DESC
          LIMIT 5
       ) iv
       ORDER BY iv.created_at, iv.id`,
      [kbId]
    )
    return (result.rows as Array<Record<string, unknown>>).map((row) => {
      const version: IndexVersionSummary = {
        id: String(row.id),
        label: String(row.label),
        createdAt: iso(row.created_at),
        documentCount: Number(row.document_count),
        chunkCount: Number(row.chunk_count),
        status: Number(row.chunk_count) > 0 ? 'ready' : 'dirty',
        // manifest 是版本级快照：整行全空才整体置 null，其余逐字段如实返回
        manifest: mapIndexManifest(row)
      }
      return version
    })
  }
}

/**
 * 版本级 manifest 快照。整行七列全空说明该版本建于加列之前、从未写入快照，
 * 整体返回 null；否则逐字段映射，缺的字段保留 null，由 UI 单独显示「—」。
 */
function mapIndexManifest(row: Record<string, unknown>): IndexVersionManifest | null {
  const values = [
    row.parser,
    row.chunk_strategy,
    row.chunk_size,
    row.chunk_overlap,
    row.embedding_model,
    row.embedding_dimensions,
    row.distance_metric
  ]
  // SELECT 显式列出七列，未命中的行只有 null；undefined 只可能来自假连接池的残缺行。
  if (values.every((value) => value === null)) return null

  const text = (value: unknown) => (value === null ? null : String(value))
  const int = (value: unknown) => (value === null ? null : Number(value))
  return {
    parser: text(row.parser),
    chunkStrategy: text(row.chunk_strategy),
    chunkSize: int(row.chunk_size),
    chunkOverlap: int(row.chunk_overlap),
    embeddingModel: text(row.embedding_model),
    embeddingDimensions: int(row.embedding_dimensions),
    distanceMetric: text(row.distance_metric)
  }
}

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value)
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function mapKbSummary(row: Record<string, unknown>): KnowledgeBaseSummary {
  return {
    id: String(row.id),
    name: String(row.name),
    description: (row.description as string | null) ?? null,
    status: String(row.status),
    currentIndexVersionId: (row.current_index_version_id as string | null) ?? null,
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
    charCount: row.char_count === null || row.char_count === undefined ? null : Number(row.char_count),
    sourceKind: (row.source_kind as string | null) ?? null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at)
  }
}

function extensionOf(name: string): string | null {
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return null
  return name.slice(dot + 1).toLowerCase()
}
