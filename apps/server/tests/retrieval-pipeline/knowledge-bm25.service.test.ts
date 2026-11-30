/**
 * 负责：锁定 BM25 搜索 SQL 文本与参数顺序——SQL 是检索契约，不能被「顺手优化」改写。
 * 不负责：真实 pg_search 扩展行为（需要数据库，见集成测试）。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：基准没有该单测；这里按用户要求补 SQL 文本与参数顺序的回归锁。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import { KnowledgeBm25Service } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-bm25.service.js'
import type { DataSource } from 'typeorm'

function recordingDataSource(rows: unknown[] = []): {
  dataSource: DataSource
  calls: Array<{ sql: string; parameters: unknown[] | undefined }>
} {
  const calls: Array<{ sql: string; parameters: unknown[] | undefined }> = []
  const dataSource = {
    query: async (sql: string, parameters?: unknown[]) => {
      calls.push({ sql, parameters })
      return rows
    }
  } as unknown as DataSource
  return { dataSource, calls }
}

test('BM25 search keeps pdb.parse SQL and parameter order (query, kb, limit)', async () => {
  const { dataSource, calls } = recordingDataSource([])
  const service = new KnowledgeBm25Service(dataSource)

  await service.search('  预警   阈值  ', 'kb-1', 20)

  assert.equal(calls.length, 1)
  const sql = calls[0].sql
  assert.match(sql, /WHERE chunk\.id @@@ pdb\.parse\(\$1, lenient => true\)/)
  assert.match(sql, /AND document\.status = 'indexed'/)
  assert.match(sql, /AND document\.deleted_at IS NULL/)
  assert.match(sql, /AND chunk\.revision_id = document\.active_revision_id/)
  assert.match(sql, /AND \(\$2::uuid IS NULL OR chunk\.knowledge_base_id = \$2::uuid\)/)
  assert.match(sql, /INNER JOIN knowledge_documents AS document ON document\.id = chunk\.document_id/)
  assert.match(sql, /ORDER BY "bm25Score" DESC, chunk\.created_at DESC, chunk\.id/)
  assert.deepEqual(calls[0].parameters, ['预警 阈值', 'kb-1', 20])
})

test('BM25 search passes null when knowledge base is undefined', async () => {
  const { dataSource, calls } = recordingDataSource([])
  const service = new KnowledgeBm25Service(dataSource)

  await service.search('q', undefined, 5)

  assert.deepEqual(calls[0].parameters, ['q', null, 5])
})

test('BM25 search short-circuits blank query without touching the database', async () => {
  const { dataSource, calls } = recordingDataSource([])
  const service = new KnowledgeBm25Service(dataSource)

  const result = await service.search('   ', undefined, 5)

  assert.deepEqual(result, [])
  assert.equal(calls.length, 0)
})

test('BM25 search failure keeps the baseline error message', async () => {
  const dataSource = {
    query: async () => {
      throw new Error('connection reset')
    }
  } as unknown as DataSource
  const service = new KnowledgeBm25Service(dataSource)

  await assert.rejects(
    () => service.search('q', undefined, 5),
    /Error searching with BM25/
  )
})

test('BM25 infrastructure check requires pg_search extension and bm25 index', async () => {
  const calls: Array<{ sql: string; parameters: unknown[] | undefined }> = []
  const dataSource = {
    query: async (sql: string, parameters?: unknown[]) => {
      calls.push({ sql, parameters })
      if (sql.includes('pg_extension')) {
        return [{ extname: 'pg_search' }]
      }
      return [{ indexname: 'knowledge_chunks_bm25_idx' }]
    }
  } as unknown as DataSource

  await new KnowledgeBm25Service(dataSource).onModuleInit()

  assert.match(calls[0].sql, /WHERE extname = 'pg_search'/)
  assert.match(calls[1].sql, /AND indexname = \$1/)
  assert.deepEqual(calls[1].parameters, ['knowledge_chunks_bm25_idx'])
})
