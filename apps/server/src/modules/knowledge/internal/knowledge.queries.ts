/**
 * 负责：knowledge 模块共用的 SQL 片段（状态 / 块数 / 字数 / 来源）与行映射。
 * 不负责：数据库访问与业务流程。
 * 被谁调用：documents / stats / service 子模块。
 */
import type {
  IndexVersionManifest,
  KnowledgeBaseSummary,
  KnowledgeDocumentSummary
} from '@kore/share-type'
import type { KnowledgeTables } from './knowledge.shared.js'

export interface StatusBucket {
  indexed: number
  processing: number
  failed: number
}

/** 文档归属库的 manifest 版本：构建中优先，其次当前，最后最新版本。 */
export function docManifestVersionSql(tables: KnowledgeTables): string {
  return `COALESCE(
    (SELECT COALESCE(kb.building_index_version_id, kb.current_index_version_id)
       FROM ${tables.kb} kb
      WHERE kb.id = d.knowledge_base_id),
    (SELECT iv.id FROM ${tables.iv} iv
      WHERE iv.knowledge_base_id = d.knowledge_base_id
      ORDER BY iv.created_at DESC, iv.id DESC
      LIMIT 1)
  )`
}

/** 已 JOIN knowledge_bases（别名 kb）时使用的 manifest 版本表达式。 */
export function kbManifestVersionSql(tables: KnowledgeTables): string {
  return `COALESCE(
    kb.building_index_version_id,
    kb.current_index_version_id,
    (SELECT iv.id FROM ${tables.iv} iv
      WHERE iv.knowledge_base_id = kb.id
      ORDER BY iv.created_at DESC, iv.id DESC
      LIMIT 1)
  )`
}

/** 回收站专用：只看当前版本，不跟随构建中版本。 */
export function currentManifestVersionSql(tables: KnowledgeTables): string {
  return `COALESCE(
    (SELECT kb.current_index_version_id FROM ${tables.kb} kb
      WHERE kb.id = d.knowledge_base_id),
    (SELECT iv.id FROM ${tables.iv} iv
      WHERE iv.knowledge_base_id = d.knowledge_base_id
      ORDER BY iv.created_at DESC, iv.id DESC
      LIMIT 1)
  )`
}

/**
 * 文档在「构建中版本优先、否则当前版本」的 manifest 下的真实片段数。
 * 列表、统计、详情三处必须同一口径，否则会出现「已索引 0 块」这类自相矛盾的状态。
 */
export function docChunkCountSql(tables: KnowledgeTables): string {
  return `(SELECT count(*)::int
             FROM ${tables.chunk} c
            WHERE c.document_id = d.id
              AND c.revision_id = d.active_revision_id
              AND c.index_version_id = ${docManifestVersionSql(tables)})`
}

/**
 * 对外状态由真实片段数派生：只有当前 manifest 下确有片段才算已索引。
 * failed 是显式失败，保留；pending / processing 是构建过程中的真实阶段。
 */
export function docStatusSql(tables: KnowledgeTables): string {
  return `CASE
            WHEN d.status = 'failed' THEN 'failed'
            WHEN d.status = 'pending' THEN 'pending'
            WHEN d.status = 'processing' THEN 'processing'
            WHEN ${docChunkCountSql(tables)} > 0 THEN 'indexed'
            ELSE 'processing'
          END`
}

/**
 * 当前 manifest 下的字数合计。0 片段返回 null 而不是 0——「没有内容」与「0 字」
 * 是两件事，前者应显示「—」。单位是字符数（char_count 原始单位），不是字节。
 */
export function docCharCountSql(tables: KnowledgeTables): string {
  return `(SELECT CASE WHEN count(*) = 0 THEN NULL ELSE sum(c.char_count)::int END
             FROM ${tables.chunk} c
            WHERE c.document_id = d.id
              AND c.revision_id = d.active_revision_id
              AND c.index_version_id = ${docManifestVersionSql(tables)})`
}

/** 当前 manifest 下的来源类型；同一文档混了多种来源时返回 null。 */
export function docSourceKindSql(tables: KnowledgeTables): string {
  return `(SELECT CASE WHEN count(DISTINCT c.source_kind) = 1 THEN min(c.source_kind) END
             FROM ${tables.chunk} c
            WHERE c.document_id = d.id
              AND c.revision_id = d.active_revision_id
              AND c.index_version_id = ${docManifestVersionSql(tables)})`
}

/**
 * 版本级 manifest 快照。整行七列全空说明该版本建于加列之前、从未写入快照，
 * 整体返回 null；否则逐字段映射，缺的字段保留 null，由 UI 单独显示「—」。
 */
export function mapIndexManifest(row: Record<string, unknown>): IndexVersionManifest | null {
  const values = [
    row.parser,
    row.chunk_strategy,
    row.chunk_size,
    row.chunk_overlap,
    row.embedding_model,
    row.embedding_dimensions,
    row.distance_metric
  ]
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

export function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value)
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function mapKbSummary(row: Record<string, unknown>): KnowledgeBaseSummary {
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

export function mapDocSummary(row: Record<string, unknown>): KnowledgeDocumentSummary {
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
