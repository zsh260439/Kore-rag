import { describe, expect, it, vi } from 'vitest'
import type { Pool } from 'pg'
import type { KnowledgeIndexBuilder } from '../src/modules/retrieval/pg/index-builder.js'
import { createAIndexBuilder } from '../src/modules/knowledge/a-index-builder.js'
import { IndexBuilderPendingError } from '../src/modules/knowledge/knowledge.service.js'

const IV_ID = 'iv-1'

/** 只回放本次适配器需要的三条 SQL，按语句前缀分流。 */
function stubPool(chunkCount: number, counts = { n: chunkCount, d: chunkCount > 0 ? 1 : 0 }) {
  const queries: Array<{ sql: string; params: unknown[] }> = []
  const pool = {
    async query(sql: string, params?: unknown[]) {
      queries.push({ sql, params: params ?? [] })
      if (sql.includes('FROM kore.index_versions')) {
        return { rows: [{ id: IV_ID, label: 'kore-v1' }] }
      }
      if (sql.includes('count(*)::int AS n FROM kore.knowledge_chunks')) {
        return { rows: [{ n: chunkCount }] }
      }
      if (sql.includes('count(*)::int AS n, count(DISTINCT')) {
        return { rows: [counts] }
      }
      return { rows: [] }
    },
    async connect() {
      return {
        async query(sql: string, params?: unknown[]) {
          queries.push({ sql, params: params ?? [] })
          return { rows: [] }
        },
        release() {}
      }
    }
  }
  return { pool: pool as unknown as Pool, queries }
}

function stubIndexBuilder(result = { total: 1, embedded: 1, skipped: 0 }) {
  return {
    buildKnowledgeIndex: vi.fn(async () => result)
  } as unknown as KnowledgeIndexBuilder & { buildKnowledgeIndex: ReturnType<typeof vi.fn> }
}

describe('AINDEX-001 单文档重建透传 documentIds', () => {
  it('documentIds 同时传给构建器与计数 SQL，避免统计串到全库', async () => {
    const { pool, queries } = stubPool(2, { n: 2, d: 1 })
    const indexBuilder = stubIndexBuilder()
    const port = createAIndexBuilder({ pool, schema: 'kore', indexBuilder })

    const result = await port.buildIndex('kb-1', ['d-1'])

    expect(indexBuilder.buildKnowledgeIndex).toHaveBeenCalledWith({
      kbId: 'kb-1',
      indexVersionId: IV_ID,
      documentIds: ['d-1']
    })
    const countSql = queries.find((q) => q.sql.includes('count(DISTINCT'))
    expect(countSql?.sql).toContain('document_id = ANY($3::uuid[])')
    expect(countSql?.params).toEqual(['kb-1', IV_ID, ['d-1']])
    expect(result).toMatchObject({ indexVersionId: IV_ID, documentCount: 1, chunkCount: 2 })
    // 整批成功才写不可变 manifest 并切换 current pointer，两个动作必须成对出现。
    expect(queries.some((q) => q.sql.includes('INSERT INTO kore.index_version_items'))).toBe(true)
    expect(queries.some((q) => q.sql.includes('SET current_index_version_id'))).toBe(true)
  })

  it('全库重建传空数组，计数不带文档过滤', async () => {
    const { pool } = stubPool(5, { n: 5, d: 2 })
    const indexBuilder = stubIndexBuilder()
    const port = createAIndexBuilder({ pool, schema: 'kore', indexBuilder })

    const result = await port.buildIndex('kb-1', [])

    expect(indexBuilder.buildKnowledgeIndex).toHaveBeenCalledWith({
      kbId: 'kb-1',
      indexVersionId: IV_ID,
      documentIds: []
    })
    expect(result.documentCount).toBe(2)
    expect(result.status).toBe('ready')
  })

  it('部分嵌入时返回 failed，不把半成品标成 ready', async () => {
    const { pool, queries } = stubPool(3, { n: 3, d: 1 })
    const indexBuilder = stubIndexBuilder({ total: 3, embedded: 2, skipped: 1 })
    const port = createAIndexBuilder({ pool, schema: 'kore', indexBuilder })

    const result = await port.buildIndex('kb-1', [])

    expect(result.status).toBe('failed')
    expect(queries.some((q) => q.sql.includes('index_version_items'))).toBe(false)
    expect(queries.some((q) => q.sql.includes('SET current_index_version_id'))).toBe(false)
  })

  it('全部片段都跳过嵌入时返回 failed', async () => {
    const { pool } = stubPool(3, { n: 3, d: 1 })
    const indexBuilder = stubIndexBuilder({ total: 3, embedded: 0, skipped: 3 })
    const port = createAIndexBuilder({ pool, schema: 'kore', indexBuilder })

    const result = await port.buildIndex('kb-1', [])

    expect(result.status).toBe('failed')
  })

  it('没有待嵌入片段时返回 ready，不把 no-op 当失败', async () => {
    const { pool } = stubPool(0, { n: 0, d: 0 })
    const indexBuilder = stubIndexBuilder({ total: 0, embedded: 0, skipped: 0 })
    const port = createAIndexBuilder({ pool, schema: 'kore', indexBuilder })

    const result = await port.buildIndex('kb-1', [])

    expect(result.status).toBe('ready')
  })
})

describe('AINDEX-002 缺口诚实返回', () => {
  it('文档尚无片段时抛待接，不伪造构建成功', async () => {
    const { pool } = stubPool(0, { n: 0, d: 0 })
    const indexBuilder = stubIndexBuilder()
    const port = createAIndexBuilder({ pool, schema: 'kore', indexBuilder })

    await expect(port.buildIndex('kb-1', ['d-9'])).rejects.toBeInstanceOf(IndexBuilderPendingError)
    expect(indexBuilder.buildKnowledgeIndex).not.toHaveBeenCalled()
  })

  it('KB 无索引版本时抛待接', async () => {
    const pool = {
      async query() {
        return { rows: [] }
      }
    } as unknown as Pool
    const port = createAIndexBuilder({ pool, schema: 'kore', indexBuilder: stubIndexBuilder() })

    await expect(port.buildIndex('kb-1', [])).rejects.toBeInstanceOf(IndexBuilderPendingError)
  })
})
