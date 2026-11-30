/**
 * 负责：BM25 关键词召回——pgsearch（pdb）索引的建索引与搜索 SQL，产出关键词侧候选。
 * 不负责：向量召回、排序融合（在 vector-store / rrf）。
 * 被谁调用：knowledge-retrieval 召回执行阶段。
 *
 * 适配：基准用 Nest `@Injectable` / `OnModuleInit` / `Logger` / `InternalServerErrorException`，
 * 这里改为普通 class，`onModuleInit` 保留为普通方法，异常改 `Error`（消息文本不变）。
 */

import { DataSource } from 'typeorm'
import type { KnowledgeRetrievalCandidate } from './knowledge-retrieval.types.js'
const BM25_INDEX_NAME = 'knowledge_chunks_bm25_idx'

/*
 * 列名适配：基准走 TypeORM 实体，表 `knowledge_document`（单数）与列 `documentId/revisionId/`
 * `activeRevisionId/updatedAt` 都是实体映射出来的驼峰。本项目 schema 是复数表名 + 蛇形列，
 * 且 `knowledge_chunks` 没有 `updated_at`（只有 `created_at`），因此这里只换标识符，
 * 别名（"chunkId"/"bm25Score" 等）与排序语义保持不变。
 */
const BM25_SEARCH_SQL = `
  SELECT
    chunk.id AS "chunkId",
    chunk.document_id AS "documentId",
    chunk.document_name AS "documentName",
    chunk.sequence AS "sequence",
    chunk.section_path AS "sectionPath",
    chunk.primary_title AS "primaryTitle",
    chunk.content AS "content",
    COALESCE(pdb.score(chunk.id), 0)::float8 AS "bm25Score"
  FROM knowledge_chunks AS chunk
  INNER JOIN knowledge_documents AS document ON document.id = chunk.document_id
  WHERE chunk.id @@@ pdb.parse($1, lenient => true)
    AND document.status = 'indexed'
    AND document.deleted_at IS NULL
    AND chunk.revision_id = document.active_revision_id
    AND ($2::uuid IS NULL OR chunk.knowledge_base_id = $2::uuid)
  ORDER BY "bm25Score" DESC, chunk.created_at DESC, chunk.id
  LIMIT $3
`
type KnowledgeBm25Row = {
  chunkId: string
  documentId: string
  documentName: string
  sequence: number | string | null
  sectionPath: string | null
  primaryTitle: string | null
  content: string
  bm25Score: number | string
}
export class KnowledgeBm25Service {

  constructor(private readonly dataSource: DataSource) {}

  async onModuleInit(): Promise<void> {
    await this.assertInfrastructureReady()
  }

  async search(query: string, knowledgeaBaseId: string | undefined, limit: number): Promise<KnowledgeRetrievalCandidate[]> {
    const normalizedQuery = normalizeBm25Query(query)
    if (!normalizedQuery) {
      return []
    }

    try {
      const rows = (await this.dataSource.query(BM25_SEARCH_SQL, [
        normalizedQuery,
        knowledgeaBaseId ?? null,
        limit
      ])) as KnowledgeBm25Row[]

      return rows.map((row, index) => ({
        chunkId: row.chunkId,
        documentId: row.documentId,
        documentName: row.documentName,
        sequence: row.sequence === null ? null : Number(row.sequence),
        sectionPath: row.sectionPath,
        primaryTitle: row.primaryTitle,
        content: row.content,
        bm25Score: Number(row.bm25Score),
        vectorScore: null,
        bm25Rank: index + 1,
        vectorRank: null,
        matchedBy: ['bm25'],
      }))
    } catch {
      throw new Error('Error searching with BM25')
    }
  }

  private async assertInfrastructureReady(): Promise<void> {
    const extensions = (await this.dataSource.query(`
        SELECT extname
        FROM pg_extension
        WHERE extname = 'pg_search'
        LIMIT 1
        `)) as Array<{extname: string}>
    if (!extensions.length) {
      throw new Error('pg_search extension is not installed')
    }

    const indexes = (await this.dataSource.query(
      `
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = current_schema()
        AND tablename = 'knowledge_chunks'
        AND indexname = $1
      LIMIT 1
      `,
      [BM25_INDEX_NAME]
    )) as Array<{indexname: string}>

    if (!indexes.length) {
      throw new Error(`${BM25_INDEX_NAME} is not installed`)
    }
  }
}

function normalizeBm25Query(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}
