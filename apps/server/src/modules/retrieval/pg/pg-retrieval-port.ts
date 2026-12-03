import type { Pool } from 'pg'
import { buildBm25Sql } from '../bm25-search.js'
import { buildVectorSql } from '../vector-search.js'
import type {
  ChunkRow,
  KnowledgeSearchQuery,
  RetrievalPort
} from '../retrieval.types.js'

export interface PgRetrievalPortDeps {
  pool: Pool
  /** 查询向量提供者；无真实 embedding provider 时返回 null，vector 通道静默空返回。 */
  embed: (query: string) => Promise<number[] | null>
  /** 隔离测试 schema；生产 schema 由部署配置注入。 */
  schema?: string
}

/**
 * 真实 PG/pgvector 检索端口适配器。
 * SQL 文本与参数完全复用既有构造器（bm25-search / vector-search），本类只负责连接、
 * search_path 隔离与行映射；不新增检索规则、不做第二轮检索。
 */
export class PgRetrievalPort implements RetrievalPort {
  constructor(private readonly deps: PgRetrievalPortDeps) {}

  async bm25(query: KnowledgeSearchQuery): Promise<ChunkRow[]> {
    const statement = buildBm25Sql(query)
    const rows = await this.run(statement.sql, statement.params)
    return rows.map(mapChunkRow)
  }

  async vector(query: KnowledgeSearchQuery): Promise<ChunkRow[]> {
    const embedding = await this.deps.embed(query.query)
    if (embedding === null) return []
    const statement = buildVectorSql(query, embedding)
    const rows = await this.run(statement.sql, statement.params)
    return rows.map(mapChunkRow)
  }

  private async run(sql: string, params: unknown[]): Promise<Array<Record<string, unknown>>> {
    const client = await this.deps.pool.connect()
    try {
      if (this.deps.schema !== undefined) {
        await client.query(`SET search_path TO ${this.deps.schema}, public`)
      }
      const result = await client.query(sql, params)
      return result.rows as Array<Record<string, unknown>>
    } finally {
      client.release()
    }
  }
}

export function mapChunkRow(row: Record<string, unknown>): ChunkRow {
  return {
    chunkId: String(row.chunkId),
    documentId: String(row.documentId),
    revisionId: String(row.revisionId),
    indexVersionId: String(row.indexVersionId),
    knowledgeBaseId: String(row.knowledgeBaseId),
    documentName: String(row.documentName ?? ''),
    ext: String(row.ext ?? ''),
    page: (row.page as number | null) ?? null,
    section: (row.section as string | null) ?? null,
    sequence: (row.sequence as number | null) ?? null,
    primaryTitle: (row.primaryTitle as string | null) ?? null,
    content: String(row.content),
    documentRole: (row.documentRole as string | null) ?? null,
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    bm25Score: (row.bm25Score as number | null) ?? null,
    vectorDistance: (row.vectorDistance as number | null) ?? null,
    deletedAt: (row.deletedAt as string | null) ?? null
  }
}
