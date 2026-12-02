/**
 * 负责：索引版本创建 / 切换、整库与单篇重切、构建中的文档状态推进。
 * 不负责：KB / 文档 CRUD、统计聚合、HTTP 边界。
 * 被谁调用：knowledge.service（门面）与 knowledge.documents.service（上传前确保版本）。
 */
import type { Pool } from 'pg'
import type { IndexBuildFailure, IndexBuildResult, StructureAwareChunkConfig } from '@kore/share-type'
import { createEmbeddingPort } from '../llm/embedding/create-embedding-port.js'
import {
  createDefaultParseOptions,
  createParseOptions,
  indexDocumentFromSource,
  normalizeChunkConfig,
  type ParseKnowledgeDocumentOptions
} from './ingestion/index.js'
import { createEnvReader, createSettingsOcrEnv } from './ingestion/knowledge-ingestion-config.js'
import type { IndexBuilderPort, SettingsReader } from './internal/knowledge.contracts.js'
import { IndexBuilderPendingError, KnowledgeBuildInProgressError } from './internal/knowledge.errors.js'
import { assertKbExists, knowledgeTables, type KnowledgeTables } from './internal/knowledge.shared.js'
import { KnowledgeIndexVersionsService } from './knowledge.index-versions.service.js'

/** 解析抖动是单篇问题：同一篇最多尝试 3 次，仍失败才记入失败清单。 */
const INDEX_BUILD_MAX_ATTEMPTS = 3

export interface KnowledgeBuildDeps {
  pool: Pool
  schema: string
  builder?: IndexBuilderPort
  settings?: SettingsReader
}

export class KnowledgeBuildService {
  private readonly tables: KnowledgeTables
  private readonly versions: KnowledgeIndexVersionsService

  constructor(private readonly deps: KnowledgeBuildDeps) {
    this.tables = knowledgeTables(deps.schema)
    this.versions = new KnowledgeIndexVersionsService(deps)
  }

  /**
   * 重建索引：按当前生效的切块参数重新解析切片，再补齐向量。
   * 传 label 时新建一个索引版本（整库重建）并切过去；不传则原地重建当前版本。
   */
  async buildIndex(kbId: string, documentIds: string[], label?: string): Promise<IndexBuildResult> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    if (this.deps.builder === undefined) throw new IndexBuilderPendingError()

    // 跨进程/跨请求的构建锁：同一 KB 同时只允许一个构建。
    // 用会话级 advisory lock，构建结束或抛错都必须释放；重复点击直接 409。
    const lockClient = await this.deps.pool.connect()
    const lockKey = `knowledge-build:${kbId}`
    try {
      const locked = await lockClient.query('SELECT pg_try_advisory_lock(hashtext($1)) AS ok', [lockKey])
      if (!(locked.rows[0] as { ok: boolean } | undefined)?.ok) {
        throw new KnowledgeBuildInProgressError()
      }
      try {
        return await this.runBuild(kbId, documentIds, label)
      } finally {
        await lockClient.query('SELECT pg_advisory_unlock(hashtext($1))', [lockKey])
      }
    } finally {
      lockClient.release()
    }
  }

  private async runBuild(kbId: string, documentIds: string[], label?: string): Promise<IndexBuildResult> {
    const builder = this.deps.builder
    if (builder === undefined) throw new IndexBuilderPendingError()
    const chunkConfig = await this.chunkConfigFor(kbId)
    const previousIndexVersionId = label === undefined ? null : await this.versions.currentIndexVersionId(kbId)
    const indexVersionId =
      label === undefined
        ? await this.ensureIndexVersion(kbId, chunkConfig)
        : await this.versions.createIndexVersion(kbId, label, chunkConfig)

    // 重建一开始就把受影响文档标成待切分：其他页面/重新进入时能看到队列，
    // 每开始一篇再切成处理中，切完由索引器写成已索引。
    await this.deps.pool.query(
      `UPDATE ${this.tables.kb} SET building_index_version_id = $2, updated_at = now() WHERE id = $1`,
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
            `UPDATE ${this.tables.iv} SET chunk_size = $2, chunk_overlap = $3 WHERE id = $1`,
            [indexVersionId, chunkConfig.targetChars, chunkConfig.overlapChars]
          )
        }
      } else if (previousIndexVersionId !== null) {
        // 解析失败的文档沿用旧版本片段，保证新版本对整库仍然完整
        for (const failure of failures) {
          await this.carryOverDocument(failure.documentId, previousIndexVersionId, indexVersionId)
        }
      }

      const built = await builder.buildIndex(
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
          `UPDATE ${this.tables.kb} SET building_index_version_id = NULL, updated_at = now()
            WHERE id = $1 AND building_index_version_id = $2`,
          [kbId, indexVersionId]
        )
      }
    }
  }

  /** 启动时清掉上次异常退出留下的构建标记，避免统计口径停在半成品版本。 */
  async clearStaleBuildMarkers(): Promise<number> {
    const stale = await this.deps.pool.query(
      `SELECT id FROM ${this.tables.kb} WHERE building_index_version_id IS NOT NULL`
    )
    const kbIds = (stale.rows as Array<{ id: string }>).map((row) => row.id)
    if (kbIds.length === 0) return 0

    // 崩溃前已切进构建版本、但指针未切换的文档：先把 active revision 回填成
    // 当前版本绑定的 revision，片段与配置才会回到同一版本；没有旧绑定的保持原状。
    await this.deps.pool.query(
      `UPDATE ${this.tables.doc} d
          SET active_revision_id = COALESCE((
                SELECT ivi.revision_id FROM ${this.tables.items} ivi
                 WHERE ivi.document_id = d.id
                   AND ivi.index_version_id = kb.current_index_version_id
              ), d.active_revision_id),
              status = CASE
                WHEN d.status IN ('pending', 'processing') THEN 'indexed'
                ELSE d.status
              END,
              updated_at = now()
         FROM ${this.tables.kb} kb
        WHERE d.knowledge_base_id = kb.id
          AND d.deleted_at IS NULL
          AND kb.id = ANY($1::uuid[])`,
      [kbIds]
    )
    await this.deps.pool.query(
      `UPDATE ${this.tables.kb} SET building_index_version_id = NULL, updated_at = now()
        WHERE id = ANY($1::uuid[])`,
      [kbIds]
    )
    return kbIds.length
  }

  /** 切换当前索引版本：只改 KB 指针，历史 run 仍读各自 manifest。 */
  async setCurrentIndexVersion(kbId: string, indexVersionId: string): Promise<void> {
    await this.versions.setCurrentIndexVersion(kbId, indexVersionId)
  }

  /**
   * 当前生效的切块参数：全局设置 + 单库 override 合并后的值。
   * 未注入设置端口时退回默认配置（脚本与单测路径），不假装读过设置。
   */
  async chunkConfigFor(kbId: string): Promise<StructureAwareChunkConfig> {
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
  async parseOptionsFor(kbId: string): Promise<ParseKnowledgeDocumentOptions> {
    if (this.deps.settings === undefined) return createDefaultParseOptions()
    const { values } = await this.deps.settings.readState(kbId)
    return createParseOptions(createSettingsOcrEnv(createEnvReader(), values))
  }

  /** 上传前确保 KB 有可用索引版本：没有就新建 v{n} 并把 manifest 写成真实解析 / 切块配置。 */
  async ensureIndexVersion(kbId: string, chunkConfig: StructureAwareChunkConfig): Promise<string> {
    return this.versions.ensureIndexVersion(kbId, chunkConfig)
  }

  /** 把本次重建涉及的未删除文档标成 pending，返回受影响的 ID；documentIds 为空表示整库。 */
  private async markDocumentsPending(kbId: string, documentIds: string[]): Promise<string[]> {
    const result = await this.deps.pool.query(
      `UPDATE ${this.tables.doc} d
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
      `UPDATE ${this.tables.doc} d
          SET status = CASE
                WHEN EXISTS (
                  SELECT 1 FROM ${this.tables.chunk} c
                   WHERE c.document_id = d.id
                     AND c.index_version_id = $2
                     AND c.revision_id = d.active_revision_id
                ) THEN 'indexed'
                WHEN EXISTS (
                  SELECT 1 FROM ${this.tables.chunk} c2
                   WHERE c2.document_id = d.id
                     AND c2.revision_id = d.active_revision_id
                     AND c2.index_version_id = COALESCE(
                       (SELECT kb.current_index_version_id FROM ${this.tables.kb} kb
                         WHERE kb.id = d.knowledge_base_id),
                       (SELECT iv.id FROM ${this.tables.iv} iv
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

  /** 按当前生效设置重切指定文档（documentIds 为空表示整库）。 */
  private async reindexInto(
    kbId: string,
    indexVersionId: string,
    documentIds: string[],
    chunkConfig: StructureAwareChunkConfig
  ): Promise<IndexBuildFailure[]> {
    const docsResult = await this.deps.pool.query(
      `SELECT id, name, ext, source_path
         FROM ${this.tables.doc}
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
        `UPDATE ${this.tables.doc} SET status = 'processing', updated_at = now() WHERE id = $1`,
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
   * 不复制的话，新版本会静默少几篇文档，切过去后这些文档显示「0 块/处理中」。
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
        `INSERT INTO ${this.tables.chunk}
           (id, document_id, revision_id, index_version_id, knowledge_base_id, document_name, ext, page,
            section_path, content, document_role, tags, embedding, created_at, sequence,
            primary_title, block_types, char_count, token_count, content_hash, source_kind)
         SELECT gen_random_uuid(), c.document_id, c.revision_id, $3, c.knowledge_base_id, c.document_name,
                c.ext, c.page, c.section_path, c.content, c.document_role, c.tags, c.embedding,
                c.created_at, c.sequence, c.primary_title, c.block_types, c.char_count, c.token_count,
                c.content_hash, c.source_kind
           FROM ${this.tables.chunk} c
          WHERE c.document_id = $1 AND c.index_version_id = $2`,
        [documentId, fromIndexVersionId, toIndexVersionId]
      )
      await client.query(
        `INSERT INTO ${this.tables.items} (index_version_id, document_id, revision_id)
         SELECT $3, $1, revision_id
           FROM ${this.tables.items}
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

}
