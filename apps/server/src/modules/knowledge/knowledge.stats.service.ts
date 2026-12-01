/**
 * 负责：控制台 / 单库统计聚合、索引版本列表与分块大小分布。
 * 不负责：文档 CRUD、构建执行、HTTP 边界。
 * 被谁调用：knowledge.service（门面）。
 */
import type { Pool } from 'pg'
import type {
  ChunkSizeStats,
  ConsoleStats,
  IndexVersionSummary,
  KnowledgeBaseStats
} from '@kore/share-type'
import {
  docStatusSql,
  iso,
  mapIndexManifest,
  round1,
  type StatusBucket
} from './internal/knowledge.queries.js'
import { assertKbExists, knowledgeTables, type KnowledgeTables } from './internal/knowledge.shared.js'

export interface KnowledgeStatsDeps {
  pool: Pool
  schema: string
}

export class KnowledgeStatsService {
  private readonly tables: KnowledgeTables

  constructor(private readonly deps: KnowledgeStatsDeps) {
    this.tables = knowledgeTables(deps.schema)
  }

  async consoleStats(): Promise<ConsoleStats> {
    // 已软删 KB 的数据不再计入总览，否则删库后总数不降，和列表口径打架。
    const liveKb = `knowledge_base_id IN (SELECT id FROM ${this.tables.kb} WHERE status <> 'deleted')`
    const [kb, docs, chunks, iv, buckets] = await Promise.all([
      this.countRow(this.tables.kb, "status <> 'deleted'"),
      this.countRow(this.tables.doc, `deleted_at IS NULL AND ${liveKb}`),
      this.activeManifestChunkCount(),
      this.countRow(this.tables.iv, liveKb),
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
    await assertKbExists(this.deps.pool, this.tables, kbId)
    const [documents, deleted, chunks, indexVersions, readyAgg, chunkSize, pointer] = await Promise.all([
      this.countRow(this.tables.doc, 'knowledge_base_id = $1 AND deleted_at IS NULL', [kbId]),
      this.countRow(this.tables.doc, 'knowledge_base_id = $1 AND deleted_at IS NOT NULL', [kbId]),
      this.activeManifestChunkCount('c.knowledge_base_id = $1', [kbId]),
      this.listIndexVersions(kbId),
      this.readyDocChunkAggregate(kbId),
      this.chunkSizeStats(kbId),
      this.deps.pool.query(
        // 构建期对外展示目标版本：列表、详情、索引配置都指向同一版本，避免
        // 「分块来自新版本、配置却写旧版本」；搜索仍由 current 指针决定。
        `SELECT COALESCE(building_index_version_id, current_index_version_id) AS current_index_version_id
           FROM ${this.tables.kb} WHERE id = $1`,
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
           FROM ${this.tables.chunk} c
           JOIN ${this.tables.doc} d ON d.id = c.document_id
           JOIN ${this.tables.kb} kb ON kb.id = c.knowledge_base_id
          WHERE c.knowledge_base_id = $1
            AND d.deleted_at IS NULL
            AND c.revision_id = d.active_revision_id
            AND c.index_version_id = COALESCE(
              kb.building_index_version_id,
              kb.current_index_version_id,
              (SELECT iv.id FROM ${this.tables.iv} iv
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

  /** ready 文档在其当前 manifest 下的 chunk 总数与文档数；无 ready 文档时平均值为 null。 */
  private async readyDocChunkAggregate(kbId: string): Promise<{ docs: number; chunks: number }> {
    const result = await this.deps.pool.query(
      `SELECT count(DISTINCT d.id)::int AS docs, count(c.id)::int AS chunks
         FROM ${this.tables.doc} d
         LEFT JOIN ${this.tables.chunk} c
           ON c.document_id = d.id
          AND c.revision_id = d.active_revision_id
          AND c.index_version_id = COALESCE(
            (SELECT COALESCE(kb.building_index_version_id, kb.current_index_version_id)
               FROM ${this.tables.kb} kb
              WHERE kb.id = d.knowledge_base_id),
            (SELECT iv.id FROM ${this.tables.iv} iv
              WHERE iv.knowledge_base_id = d.knowledge_base_id
              ORDER BY iv.created_at DESC, iv.id DESC
              LIMIT 1)
          )
        WHERE d.knowledge_base_id = $1 AND d.deleted_at IS NULL AND ${docStatusSql(this.tables)} = 'indexed'`,
      [kbId]
    )
    const row = result.rows[0] as Record<string, unknown>
    return { docs: Number(row.docs), chunks: Number(row.chunks) }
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
         FROM ${this.tables.chunk} c
         JOIN ${this.tables.doc} d ON d.id = c.document_id
         JOIN ${this.tables.kb} kb ON kb.id = c.knowledge_base_id
        WHERE kb.status <> 'deleted'
          AND d.deleted_at IS NULL
          AND c.revision_id = d.active_revision_id
          AND c.index_version_id = COALESCE(
            kb.building_index_version_id,
            kb.current_index_version_id,
            (SELECT iv.id FROM ${this.tables.iv} iv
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
      `SELECT ${docStatusSql(this.tables)} AS status, count(*)::int AS n
         FROM ${this.tables.doc} d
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
                (SELECT count(DISTINCT c.document_id)::int FROM ${this.tables.chunk} c WHERE c.index_version_id = iv.id) AS document_count,
                (SELECT count(*)::int FROM ${this.tables.chunk} c WHERE c.index_version_id = iv.id) AS chunk_count
           FROM ${this.tables.iv} iv
          WHERE iv.knowledge_base_id = $1
          ORDER BY iv.created_at DESC, iv.id DESC
          LIMIT 5
       ) iv
       ORDER BY iv.created_at, iv.id`,
      [kbId]
    )
    return (result.rows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      label: String(row.label),
      createdAt: iso(row.created_at),
      documentCount: Number(row.document_count),
      chunkCount: Number(row.chunk_count),
      status: Number(row.chunk_count) > 0 ? 'ready' : 'dirty',
      // manifest 是版本级快照：整行全空才整体置 null，其余逐字段如实返回
      manifest: mapIndexManifest(row)
    }))
  }
}
