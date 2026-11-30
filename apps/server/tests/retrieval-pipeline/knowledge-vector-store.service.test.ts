/**
 * 负责：锁定向量搜索 SQL 文本与参数顺序——余弦距离表达式与排序键是检索契约。
 * 不负责：真实 pgvector 行为与 embedding 供应商调用。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：基准没有该单测；这里按用户要求补 SQL 文本与参数顺序的回归锁。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import { KnowledgeVectorStoreService } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-vector-store.service.js'
import type { EmbeddingService } from '../../src/modules/retrieval/pipeline/candidate-retrieval/embedding.service.js'
import type { DataSource } from 'typeorm'

function embeddingStub(vector: number[] = [0.1, 0.2, 0.3]): EmbeddingService {
  return {
    embedQuery: async () => vector,
    getAccumulatedEmbedMs: () => 0,
    getQueryEmbedStats: () => ({ embeds: 0, cacheHits: 0 })
  } as unknown as EmbeddingService
}

test('vector search keeps cosine score SQL and parameter order (vector, kb, limit)', async () => {
  const calls: Array<{ sql: string; parameters: unknown[] | undefined }> = []
  const dataSource = {
    query: async (sql: string, parameters?: unknown[]) => {
      calls.push({ sql, parameters })
      return [{ id: 'chunk-1', content: 'c', metadata: null, score: '0.75' }]
    }
  } as unknown as DataSource
  const service = new KnowledgeVectorStoreService(embeddingStub([0.1, 0.2, 0.3]), dataSource)

  const result = await service.similaritySearchWithScore('q', 12, 'kb-1')

  assert.equal(calls.length, 1)
  assert.match(calls[0].sql, /WHERE chunk\.embedding IS NOT NULL/)
  assert.match(calls[0].sql, /AND document\.status = 'indexed'/)
  assert.match(calls[0].sql, /AND document\.deleted_at IS NULL/)
  assert.match(calls[0].sql, /AND chunk\.revision_id = document\.active_revision_id/)
  assert.match(calls[0].sql, /INNER JOIN knowledge_documents AS document ON document\.id = chunk\.document_id/)
  assert.match(calls[0].sql, /1 - \(chunk\.embedding <=> \$1::vector\) AS score/)
  assert.match(calls[0].sql, /ORDER BY chunk\.embedding <=> \$1::vector/)
  assert.deepEqual(calls[0].parameters, ['[0.1,0.2,0.3]', 'kb-1', 12])
  assert.equal(result[0][0].id, 'chunk-1')
  assert.equal(result[0][1], 0.75)
})

test('vector search passes null when knowledge base is undefined', async () => {
  const calls: Array<{ sql: string; parameters: unknown[] | undefined }> = []
  const dataSource = {
    query: async (sql: string, parameters?: unknown[]) => {
      calls.push({ sql, parameters })
      return []
    }
  } as unknown as DataSource
  const service = new KnowledgeVectorStoreService(embeddingStub([0.5]), dataSource)

  await service.similaritySearchWithScore('q', 3)

  assert.deepEqual(calls[0].parameters, ['[0.5]', null, 3])
})

test('vector infrastructure check requires vector extension, embedding column and HNSW index', async () => {
  const calls: string[] = []
  const dataSource = {
    query: async (sql: string) => {
      calls.push(sql)
      if (sql.includes('pg_extension')) {
        return [{ extname: 'vector' }]
      }
      if (sql.includes('information_schema.columns')) {
        return [{ column_name: 'embedding', udt_name: 'vector' }]
      }
      return [{ indexname: 'knowledge_chunks_embedding_hnsw_idx', indexdef: 'CREATE INDEX ... USING hnsw (embedding vector_cosine_ops)' }]
    }
  } as unknown as DataSource

  await new KnowledgeVectorStoreService(embeddingStub(), dataSource).onModuleInit()

  assert.equal(calls.length, 3)
  assert.match(calls[0], /WHERE extname = 'vector'/)
  assert.match(calls[1], /column_name = 'embedding'/)
  assert.match(calls[2], /AND indexname = \$1/)
})
