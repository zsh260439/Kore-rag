import type { Pool } from 'pg'
import type { EmbeddingPort } from '../../llm/embedding/embedding.port.js'
import { reconcileEmbeddingDimension } from './embedding-schema.js'

export interface IndexBuildOptions {
  kbId: string
  indexVersionId: string
  /** 强制重嵌全部片段；默认仅补 embedding 为空的片段。 */
  force?: boolean
  batchSize?: number
  /** 单文档重建：只补指定文档的片段；缺省或空数组表示整个 KB。 */
  documentIds?: string[]
}

export interface IndexBuildResult {
  kbId: string
  indexVersionId: string
  provider: string
  fingerprint: string
  dimensions: number | null
  total: number
  embedded: number
  skipped: number
  batches: number
  dimensionRecreated: boolean
}

const DEFAULT_BATCH_SIZE = 16

/**
 * 索引构建器：按当前 embedding 指纹对齐 schema 维度，再把语料片段批量写入向量。
 * 仅操作调用方指定 schema（kore）；无 provider 时不编造向量，统计如实标注 skipped。
 */
export class KnowledgeIndexBuilder {
  constructor(
    private readonly deps: { pool: Pool; schema: string; port: EmbeddingPort }
  ) {}

  /** 暴露给上层的批量嵌入入口：透传端口，等长同序；无 provider 返回 null。 */
  embedCorpus(texts: string[]): Promise<number[][] | null> {
    return this.deps.port.embedMany(texts)
  }

  /** 按端口真实维度对齐 embedding 列；无 provider 时不动 schema。 */
  async reconcileSchema(): Promise<{ dimensions: number | null; recreated: boolean }> {
    if (this.deps.port.dimensions === null) {
      return { dimensions: null, recreated: false }
    }
    const result = await reconcileEmbeddingDimension(this.deps.pool, this.deps.schema, this.deps.port.dimensions)
    return { dimensions: result.current, recreated: result.recreated }
  }

  /** 构建（或补齐）指定 KB / 索引版本的向量通道；单轮批量写入，不做二次检索。 */
  async buildKnowledgeIndex(options: IndexBuildOptions): Promise<IndexBuildResult> {
    const { pool, schema, port } = this.deps
    const force = options.force ?? false
    const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE
    const documentIds = options.documentIds ?? []

    const dimension = await this.reconcileSchema()

    const pending = await pool.query(
      `SELECT id, content FROM ${schema}.knowledge_chunks
        WHERE knowledge_base_id = $1 AND index_version_id = $2
          AND ($3 OR embedding IS NULL)
          AND (cardinality($4::uuid[]) = 0 OR document_id = ANY($4::uuid[]))
        ORDER BY id`,
      [options.kbId, options.indexVersionId, force, documentIds]
    )
    const rows = pending.rows as Array<{ id: string; content: string }>

    let embedded = 0
    let batches = 0
    let dimensionRecreated = dimension.recreated

    if (port.available && rows.length > 0) {
      for (let start = 0; start < rows.length; start += batchSize) {
        const batch = rows.slice(start, start + batchSize)
        const vectors = await port.embedMany(batch.map((row) => row.content))
        if (vectors === null) break
        batches += 1
        for (let i = 0; i < batch.length; i += 1) {
          await pool.query(
            `UPDATE ${schema}.knowledge_chunks SET embedding = $2::vector WHERE id = $1`,
            [batch[i].id, `[${vectors[i].join(',')}]`]
          )
          embedded += 1
        }
      }
    }

    return {
      kbId: options.kbId,
      indexVersionId: options.indexVersionId,
      provider: port.model,
      fingerprint: port.fingerprint,
      dimensions: port.dimensions,
      total: rows.length,
      embedded,
      skipped: rows.length - embedded,
      batches,
      dimensionRecreated
    }
  }
}

export function createIndexBuilder(deps: {
  pool: Pool
  schema: string
  port: EmbeddingPort
}): KnowledgeIndexBuilder {
  return new KnowledgeIndexBuilder(deps)
}
