/**
 * 负责：向量召回——HNSW 索引的建索引与近邻搜索，产出语义侧候选。
 * 不负责：关键词召回、融合排序、embedding 客户端构造（在 bm25 / rrf / embedding.service）。
 * 被谁调用：knowledge-retrieval 召回执行阶段。
 *
 * 适配：基准用 Nest `@Injectable` / `OnModuleInit` / `Logger` / `InternalServerErrorException`，
 * 这里改为普通 class，`onModuleInit` 保留为普通方法，异常改 `Error`（消息文本不变）。
 */

import { Document } from '@langchain/core/documents'
import { DataSource } from 'typeorm'
import { EmbeddingService } from './embedding.service.js'

const VECTOR_INDEX_NAME = 'knowledge_chunks_embedding_hnsw_idx'

export class KnowledgeVectorStoreService {
  constructor(
    private readonly embeddingService: EmbeddingService,
    private readonly dataSource: DataSource
  ) {}

  async onModuleInit(): Promise<void> {
    await this.assertInfrastructureReady()
  }

  /** 读取累计的 query 向量化耗时（ms）；检索前后做差得到单次检索的 embedding 耗时。 */
  getAccumulatedEmbedMs(): number {
    return this.embeddingService.getAccumulatedEmbedMs()
  }

  /** 读取 query 向量化的累计调用次数与缓存命中数，供 debug 观察真实瓶颈。 */
  getQueryEmbedStats(): { embeds: number; cacheHits: number } {
    return this.embeddingService.getQueryEmbedStats()
  }

  async similaritySearchWithScore(
    query: string,
    limit: number,
    knowledgeBaseId?: string
  ): Promise<[Document, number][]> {
    const embedding = await this.embeddingService.embedQuery(query)
    const rows = (await this.dataSource.query(
      `
        SELECT
          chunk.id,
          chunk.content,
          jsonb_build_object(
            'documentId', chunk.document_id,
            'documentName', chunk.document_name,
            'sequence', chunk.sequence,
            'sectionPath', chunk.section_path,
            'primaryTitle', chunk.primary_title
          ) AS metadata,
          1 - (chunk.embedding <=> $1::vector) AS score
        FROM knowledge_chunks AS chunk
        INNER JOIN knowledge_documents AS document ON document.id = chunk.document_id
        WHERE chunk.embedding IS NOT NULL
          AND document.status = 'indexed'
          AND document.deleted_at IS NULL
          AND chunk.revision_id = document.active_revision_id
          AND ($2::uuid IS NULL OR chunk.knowledge_base_id = $2::uuid)
        ORDER BY chunk.embedding <=> $1::vector
        LIMIT $3
      `,
      [`[${embedding.join(',')}]`, knowledgeBaseId ?? null, limit]
    )) as Array<{
      id: string
      content: string
      metadata: Record<string, unknown> | null
      score: number | string
    }>

    return rows.map((row) => [
      new Document({ id: row.id, pageContent: row.content, metadata: row.metadata ?? {} }),
      Number(row.score)
    ])
  }

  private async assertInfrastructureReady(): Promise<void> {
    const extensions = (await this.dataSource.query(`
      SELECT extname
      FROM pg_extension
      WHERE extname = 'vector'
      LIMIT 1
    `)) as Array<{ extname: string }>

    if (!extensions.length) {
      throw new Error('pgvector extension is not installed')
    }

    const embeddingColumn = (await this.dataSource.query(`
      SELECT column_name, udt_name
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'knowledge_chunks'
        AND column_name = 'embedding'
      LIMIT 1
    `)) as Array<{ column_name: string; udt_name: string }>

    if (!embeddingColumn.length || embeddingColumn[0].udt_name !== 'vector') {
      throw new Error('knowledge_chunks.embedding vector column is missing')
    }

    const indexes = (await this.dataSource.query(
      `
        SELECT indexname, indexdef
        FROM pg_indexes
        WHERE schemaname = current_schema()
          AND tablename = 'knowledge_chunks'
          AND indexname = $1
        LIMIT 1
      `,
      [VECTOR_INDEX_NAME]
    )) as Array<{ indexname: string; indexdef: string }>

    if (!indexes.length || !/using\s+hnsw/i.test(indexes[0].indexdef ?? '')) {
      throw new Error(`${VECTOR_INDEX_NAME} is not a valid HNSW index`)
    }
  }
}
