import { describe, expect, it } from 'vitest'
import type { Pool } from 'pg'
import { KnowledgeIndexBuilder } from '../src/modules/retrieval/pg/index-builder.js'
import { createNullEmbeddingPort } from '../src/modules/llm/embedding/embedding.port.js'
import type { EmbeddingPort } from '../src/modules/llm/embedding/embedding.port.js'

function stubPool(rows: Array<{ id: string; content: string }>) {
  const queries: Array<{ sql: string; params: unknown[] }> = []
  const pool = {
    async query(sql: string, params?: unknown[]) {
      queries.push({ sql, params: params ?? [] })
      if (sql.trimStart().startsWith('SELECT id, content')) {
        return { rows }
      }
      return { rows: [] }
    }
  }
  return { pool: pool as unknown as Pool, queries }
}

const OPTIONS = { kbId: 'kb-1', indexVersionId: 'idx-1', force: true }

describe('A 分区索引构建器', () => {
  it('embedCorpus 透传 embedding 端口；null 端口返回 null，不编造向量', async () => {
    const nullPort = createNullEmbeddingPort()
    const builder = new KnowledgeIndexBuilder({ pool: stubPool([]).pool, schema: 'kore', port: nullPort })
    expect(await builder.embedCorpus(['a', 'b'])).toBeNull()
  })

  it('null provider：只统计待嵌片段，不写向量、不触发维度重建', async () => {
    const { pool, queries } = stubPool([
      { id: 'c1', content: '第一段' },
      { id: 'c2', content: '第二段' }
    ])
    const builder = new KnowledgeIndexBuilder({ pool, schema: 'kore', port: createNullEmbeddingPort() })
    const result = await builder.buildKnowledgeIndex(OPTIONS)

    expect(result.total).toBe(2)
    expect(result.embedded).toBe(0)
    expect(result.skipped).toBe(2)
    expect(result.dimensions).toBeNull()
    expect(result.dimensionRecreated).toBe(false)
    expect(queries.some((q) => q.sql.includes('UPDATE'))).toBe(false)
  })

  it('真实端口：按批次嵌入并逐条回填向量，统计 embedded/skipped/batches', async () => {
    const fakePort: EmbeddingPort = {
      available: true,
      fingerprint: 'test:4',
      model: 'test-model',
      dimensions: 4,
      async embed(text) {
        return [1, 0, 0, text === '第二段' ? 1 : 0]
      },
      async embedMany(texts) {
        return texts.map((text) => [1, 0, 0, text === '第二段' ? 1 : 0])
      }
    }
    const { pool, queries } = stubPool([
      { id: 'c1', content: '第一段' },
      { id: 'c2', content: '第二段' }
    ])
    const builder = new KnowledgeIndexBuilder({ pool, schema: 'kore', port: fakePort })
    const result = await builder.buildKnowledgeIndex({ ...OPTIONS, batchSize: 1 })

    expect(result.total).toBe(2)
    expect(result.embedded).toBe(2)
    expect(result.skipped).toBe(0)
    expect(result.batches).toBe(2)
    expect(result.fingerprint).toBe('test:4')
    const updates = queries.filter((q) => q.sql.includes('UPDATE'))
    expect(updates).toHaveLength(2)
    expect(updates[0].params[0]).toBe('c1')
  })

  it('embedMany 返回 null 时中止回填，已嵌入批次如实统计', async () => {
    const port: EmbeddingPort = {
      available: true,
      fingerprint: 'test:4',
      model: 'test-model',
      dimensions: 4,
      async embed() {
        return null
      },
      async embedMany() {
        return null
      }
    }
    const { pool } = stubPool([{ id: 'c1', content: '第一段' }])
    const builder = new KnowledgeIndexBuilder({ pool, schema: 'kore', port })
    const result = await builder.buildKnowledgeIndex(OPTIONS)
    expect(result.embedded).toBe(0)
    expect(result.skipped).toBe(1)
  })

  it('单文档重建：documentIds 进 SQL 参数，缺失时按全库处理', async () => {
    const withDocs = stubPool([{ id: 'c1', content: '第一段' }])
    const builder = new KnowledgeIndexBuilder({
      pool: withDocs.pool,
      schema: 'kore',
      port: createNullEmbeddingPort()
    })
    await builder.buildKnowledgeIndex({ ...OPTIONS, documentIds: ['d-1', 'd-2'] })

    const pending = withDocs.queries[0]
    expect(pending.sql).toContain('document_id = ANY($4::uuid[])')
    expect(pending.params).toEqual(['kb-1', 'idx-1', true, ['d-1', 'd-2']])

    const all = stubPool([{ id: 'c1', content: '第一段' }])
    await new KnowledgeIndexBuilder({
      pool: all.pool,
      schema: 'kore',
      port: createNullEmbeddingPort()
    }).buildKnowledgeIndex(OPTIONS)

    // 缺省走空数组，cardinality = 0 分支覆盖全库，不会被误当成「无匹配」。
    expect(all.queries[0].params[3]).toEqual([])
  })
})
