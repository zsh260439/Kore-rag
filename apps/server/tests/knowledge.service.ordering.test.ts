import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import {
  KnowledgeService,
  type KnowledgeBaseStatsWithManifest,
} from '../src/modules/knowledge/knowledge.service.js'
import {
  createIsolatedKnowledgeSchema,
  dropIsolatedKnowledgeSchema,
} from './knowledge.schema-fixture.js'
import type { IndexVersionSummary } from '@kore/share-type'

/**
 * 契约兼容断言：manifest 扩展必须保持共享契约的全部字段。
 * share-type 属共享契约（本 lane 禁改），manifest 暂挂在模块内类型上；
 * 一旦共享契约增删字段而模块内类型没跟上，这里会在类型检查阶段失败。
 */
const assertManifestExtendsSharedContract = (
  stats: KnowledgeBaseStatsWithManifest,
): IndexVersionSummary[] => stats.indexVersions
void assertManifestExtendsSharedContract

/** 只记录 SQL，返回满足调用方最小形状的空结果。 */
function recordingPool() {
  const queries: string[] = []
  const pool = {
    async query(sql: string) {
      queries.push(sql)
      if (sql.includes('SELECT id FROM') && sql.includes('knowledge_bases')) {
        return { rows: [{ id: 'kb-1' }] }
      }
      if (sql.includes('count(*)::int AS n')) {
        return { rows: [{ n: 0 }] }
      }
      if (sql.includes('AS docs')) {
        return { rows: [{ docs: 0, chunks: 0 }] }
      }
      return { rows: [] }
    }
  }
  return { pool: pool as unknown as Pool, queries }
}

const service = (pool: Pool) => new KnowledgeService({ pool, schema: 'kore' })

describe('KNOWLEDGE-ORDER-001 列表排序稳定', () => {
  it('KB 列表在相同创建时间下用 id 兜底排序', async () => {
    const { pool, queries } = recordingPool()
    await service(pool).listKnowledgeBases()

    const kbSql = queries[0]
    expect(kbSql).toBeDefined()
    expect(kbSql).toMatch(/ORDER BY (?:kb\.)?created_at, (?:kb\.)?id/)
  })

  it('文档列表在相同创建时间下用 id 兜底排序', async () => {
    const { pool, queries } = recordingPool()
    await service(pool).listDocuments('kb-1')

    const listSql = queries.find((sql) => sql.includes('d.created_at'))
    expect(listSql).toBeDefined()
    expect(listSql).toMatch(/ORDER BY d\.created_at, d\.id/)
  })

  it('回收站在相同删除时间下用 id 兜底排序', async () => {
    const { pool, queries } = recordingPool()
    await service(pool).listTrash('kb-1')

    const trashSql = queries.find((sql) => sql.includes('d.deleted_at'))
    expect(trashSql).toBeDefined()
    expect(trashSql).toMatch(/ORDER BY d\.deleted_at DESC, d\.id/)
  })

  it('索引版本在相同创建时间下用 id 兜底排序', async () => {
    const { pool, queries } = recordingPool()
    await service(pool).knowledgeBaseStats('kb-1')

    const versionSql = queries.find(
      (sql) => sql.includes('iv.label') && sql.includes('ORDER BY iv.created_at'),
    )
    expect(versionSql).toBeDefined()
    expect(versionSql).toMatch(/ORDER BY iv\.created_at, iv\.id/)
  })

  it('索引版本只取最近 5 个：详情页标签承诺的上限必须真实生效', async () => {
    const { pool, queries } = recordingPool()
    await service(pool).knowledgeBaseStats('kb-1')

    const versionSql = queries.find((sql) => sql.includes('iv.label')) ?? ''
    expect(versionSql).toMatch(/LIMIT 5/)
  })
})

describe('KNOWLEDGE-ORDER-002 相同时间戳的行为级排序', () => {
  const pool = new Pool({ connectionString: process.env.KORE_PG_URL ?? DEFAULT_PG_URL, max: 1 })
  let schema: string | null = null
  let dbAvailable = false

  beforeAll(async () => {
    try {
      await pool.query('SELECT 1')
      dbAvailable = true
    } catch {
      return
    }
    schema = await createIsolatedKnowledgeSchema(pool, 'kore_knowledge_order')
  })

  afterAll(async () => {
    if (schema !== null) await dropIsolatedKnowledgeSchema(pool, schema)
    await pool.end()
  })

  it('数据库必须可用：行为级排序断言不得静默跳过', () => {
    // 库不可用时行为断言会全部跳过，等于没有测试；这里显式失败。
    expect(dbAvailable).toBe(true)
  })

  it('KB / 文档 / 回收站在时间戳相同时按 id 稳定排序，不受插入顺序影响', async () => {
    if (schema === null) return
    // 插入顺序与 id 顺序相反：若 SQL 缺少 id 兜底，PostgreSQL 只能返回插入顺序。
    const laterKbId = '55555555-5555-4555-8555-555555555555'
    const earlierKbId = '44444444-4444-4444-8444-444444444444'
    // 文档 / 回收站 / 索引版本都挂在 later-kb 上；只影响 KB 内相对顺序，不影响上面的 KB 列表断言。
    const kbId = laterKbId
    const laterId = '11111111-1111-4111-8111-111111111111'
    const earlierId = '00000000-0000-4000-8000-000000000000'
    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status, created_at)
       VALUES ($1, 'later-kb', 'active', '2026-11-29T00:00:00Z'),
              ($2, 'earlier-kb', 'active', '2026-11-29T00:00:00Z')`,
      [laterKbId, earlierKbId]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents (id, knowledge_base_id, name, ext, status, created_at)
       VALUES ($1, $3, 'later.md', 'md', 'indexed', '2026-11-29T00:00:00Z'),
              ($2, $3, 'earlier.md', 'md', 'indexed', '2026-11-29T00:00:00Z')`,
      [laterId, earlierId, kbId]
    )
    const deletedLaterId = '33333333-3333-4333-8333-333333333333'
    const deletedEarlierId = '22222222-2222-4222-8222-222222222222'
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents
         (id, knowledge_base_id, name, ext, status, deleted_at, created_at)
       VALUES ($1, $3, 'deleted-later.md', 'md', 'indexed', '2026-11-29T00:00:00Z', '2026-11-01T00:00:00Z'),
              ($2, $3, 'deleted-earlier.md', 'md', 'indexed', '2026-11-29T00:00:00Z', '2026-11-01T00:00:00Z')`,
      [deletedLaterId, deletedEarlierId, kbId]
    )
    const ivLaterId = '77777777-7777-4777-8777-777777777777'
    const ivEarlierId = '66666666-6666-4666-8666-666666666666'
    await pool.query(
      `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label, created_at)
       VALUES ($1, $3, 'iv-later', '2026-11-29T00:00:00Z'),
              ($2, $3, 'iv-earlier', '2026-11-29T00:00:00Z')`,
      [ivLaterId, ivEarlierId, kbId]
    )

    const isolated = new KnowledgeService({ pool, schema })
    expect((await isolated.listKnowledgeBases()).map((kb) => kb.id)).toEqual([
      earlierKbId,
      laterKbId,
    ])
    expect((await isolated.listDocuments(kbId)).map((doc) => doc.id)).toEqual([earlierId, laterId])
    expect((await isolated.listTrash(kbId)).map((doc) => doc.id)).toEqual([
      deletedEarlierId,
      deletedLaterId,
    ])
    expect(
      (await isolated.knowledgeBaseStats(kbId)).indexVersions.map((version) => version.id),
    ).toEqual([ivEarlierId, ivLaterId])
  })

  it('库内超过 5 个索引版本时只返回最近 5 个，且仍按创建时间升序', async () => {
    if (schema === null) return
    const kbId = '99999999-9999-4999-8999-999999999999'
    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status, created_at)
       VALUES ($1, 'many-versions-kb', 'active', '2026-11-29T00:00:00Z')`,
      [kbId]
    )
    // 7 个版本，创建时间递增（iv-1 最早，iv-7 最新）；应只保留最近 5 个 iv-3..iv-7
    const ids = Array.from({ length: 7 }, (_, index) =>
      `bbbbbbb${index + 1}-bbbb-4bbb-8bbb-bbbbbbbbbbbb`
    )
    await pool.query(
      `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label, created_at)
       SELECT t.id, $1, 'iv-' || t.ordinality,
              '2026-11-01T00:00:00Z'::timestamptz + (t.ordinality || ' days')::interval
         FROM unnest($2::uuid[]) WITH ORDINALITY AS t(id, ordinality)`,
      [kbId, ids]
    )

    const isolated = new KnowledgeService({ pool, schema })
    const labels = (await isolated.knowledgeBaseStats(kbId)).indexVersions.map(
      (version) => version.label
    )
    // 最近 5 个是 iv-3..iv-7；升序返回
    expect(labels).toEqual(['iv-3', 'iv-4', 'iv-5', 'iv-6', 'iv-7'])
  })

  it('索引版本带回不可变 manifest：切块参数与向量模型来自版本快照而不是当前运行配置', async () => {
    if (schema === null) return
    const kbId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status, created_at)
       VALUES ($1, 'manifest-kb', 'active', '2026-11-29T00:00:00Z')`,
      [kbId]
    )
    await pool.query(
      `INSERT INTO ${schema}.index_versions
         (id, knowledge_base_id, label, created_at,
          parser, chunk_strategy, chunk_size, chunk_overlap, embedding_model, embedding_dimensions, distance_metric)
       VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', $1, 'v1', '2026-11-01T00:00:00Z',
               'pdf 3.1', 'heading_recursive', 1400, 0, 'Qwen/Qwen3-Embedding-0.6B', 1024, 'cosine')`,
      [kbId]
    )

    const isolated = new KnowledgeService({ pool, schema })
    const [version] = (await isolated.knowledgeBaseStats(kbId)).indexVersions
    expect(version.manifest).toEqual({
      parser: 'pdf 3.1',
      chunkStrategy: 'heading_recursive',
      chunkSize: 1400,
      chunkOverlap: 0,
      embeddingModel: 'Qwen/Qwen3-Embedding-0.6B',
      embeddingDimensions: 1024,
      distanceMetric: 'cosine',
    })
  })

  it('manifest 七列全空时整体为 null，不拿当前运行配置冒充版本快照', async () => {
    if (schema === null) return
    const kbId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status, created_at)
       VALUES ($1, 'manifest-null-kb', 'active', '2026-11-29T00:00:00Z')`,
      [kbId]
    )
    await pool.query(
      `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label, created_at)
       VALUES ('ffffffff-ffff-4fff-8fff-ffffffffffff', $1, 'v1', '2026-11-01T00:00:00Z')`,
      [kbId]
    )

    const isolated = new KnowledgeService({ pool, schema })
    const [version] = (await isolated.knowledgeBaseStats(kbId)).indexVersions
    expect(version.manifest).toBeNull()
  })

  it('manifest 只有部分列时逐字段返回，缺失项保留 null 而不是补默认值', async () => {
    if (schema === null) return
    const kbId = '11111111-1111-4111-8111-111111111111'
    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status, created_at)
       VALUES ($1, 'manifest-partial-kb', 'active', '2026-11-29T00:00:00Z')`,
      [kbId]
    )
    await pool.query(
      `INSERT INTO ${schema}.index_versions
         (id, knowledge_base_id, label, created_at, chunk_strategy, chunk_size, chunk_overlap)
       VALUES ('22222222-2222-4222-8222-222222222222', $1, 'v1', '2026-11-01T00:00:00Z',
               'heading_recursive', 1400, 0)`,
      [kbId]
    )

    const isolated = new KnowledgeService({ pool, schema })
    const [version] = (await isolated.knowledgeBaseStats(kbId)).indexVersions
    expect(version.manifest).toEqual({
      parser: null,
      chunkStrategy: 'heading_recursive',
      chunkSize: 1400,
      chunkOverlap: 0,
      embeddingModel: null,
      embeddingDimensions: null,
      distanceMetric: null,
    })
  })
})

