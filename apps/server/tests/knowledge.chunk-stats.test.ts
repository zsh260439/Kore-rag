import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'
import {
  createIsolatedKnowledgeSchema,
  dropIsolatedKnowledgeSchema,
} from './knowledge.schema-fixture.js'

const pool = new Pool({ connectionString: DEFAULT_PG_URL, max: 2 })
let schema: string | null = null

const KB = '41000000-0000-4000-8000-000000000001'
const IV = '41000000-0000-4000-8000-000000000002'
const OLD_IV = '41000000-0000-4000-8000-000000000003'

beforeAll(async () => {
  try {
    await pool.query('SELECT 1')
  } catch {
    schema = null
    return
  }
  schema = await createIsolatedKnowledgeSchema(pool, 'kore_chunk_stats')
  await pool.query(
    `INSERT INTO ${schema}.knowledge_bases (id, name, status, current_index_version_id)
     VALUES ($1, 'chunk-stats', 'active', $2)`,
    [KB, IV]
  )
  await pool.query(
    `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label, created_at)
     VALUES ($1, $2, 'v1', '2026-11-02T00:00:00Z'), ($3, $2, 'v0', '2026-11-01T00:00:00Z')`,
    [IV, KB, OLD_IV]
  )
})

afterAll(async () => {
  if (schema !== null) await dropIsolatedKnowledgeSchema(pool, schema)
  await pool.end()
})

async function insertChunk(charCount: number, indexVersionId: string, sequence: number): Promise<void> {
  await pool.query(
    `INSERT INTO ${schema}.knowledge_chunks
       (id, document_id, revision_id, index_version_id, knowledge_base_id,
        content, char_count, source_kind, sequence)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, 'x', $5, 'text', $6)`,
    [
      '51000000-0000-4000-8000-000000000001',
      '61000000-0000-4000-8000-000000000001',
      indexVersionId,
      KB,
      charCount,
      sequence,
    ]
  )
}

describe('KNOWLEDGE-CHUNK-STATS 分块大小分布', () => {
  it('数据库必须可用：分块统计用例不得静默跳过', () => {
    expect(schema).not.toBeNull()
  })

  it('按当前 manifest × active revision 聚合，旧版本不混入', async () => {
    if (schema === null) return
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents
         (id, knowledge_base_id, name, ext, status, active_revision_id)
       VALUES ($1, $2, '分布.md', 'md', 'indexed', $3)`,
      [
        '51000000-0000-4000-8000-000000000001',
        KB,
        '61000000-0000-4000-8000-000000000001',
      ]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
       VALUES ($1, $2, 4)`,
      ['61000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000001']
    )

    for (const [index, chars] of [80, 120, 300, 2000].entries()) await insertChunk(chars, IV, index)
    // 旧索引版本里的 9999 字不能进入当前分布
    await insertChunk(9999, OLD_IV, 0)
    // 旧 revision（同一文档、同一当前版本）不能混入
    await pool.query(
      `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
       VALUES ($1, $2, 1)`,
      ['61000000-0000-4000-8000-000000000009', '51000000-0000-4000-8000-000000000001']
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_chunks
         (id, document_id, revision_id, index_version_id, knowledge_base_id,
          content, char_count, source_kind, sequence)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, 'x', 5000, 'text', 0)`,
      [
        '51000000-0000-4000-8000-000000000001',
        '61000000-0000-4000-8000-000000000009',
        IV,
        KB,
      ]
    )
    // 已删除文档的片段也不混入
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents
         (id, knowledge_base_id, name, ext, status, active_revision_id, deleted_at)
       VALUES ($1, $2, '已删除.md', 'md', 'indexed', $3, now())`,
      ['51000000-0000-4000-8000-000000000002', KB, '61000000-0000-4000-8000-000000000002']
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
       VALUES ($1, $2, 1)`,
      ['61000000-0000-4000-8000-000000000002', '51000000-0000-4000-8000-000000000002']
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_chunks
         (id, document_id, revision_id, index_version_id, knowledge_base_id,
          content, char_count, source_kind, sequence)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, 'x', 4000, 'text', 0)`,
      [
        '51000000-0000-4000-8000-000000000002',
        '61000000-0000-4000-8000-000000000002',
        IV,
        KB,
      ]
    )

    const stats = await new KnowledgeService({ pool, schema }).knowledgeBaseStats(KB)

    expect(stats.chunkSize).not.toBeNull()
    expect(stats.chunkSize?.count).toBe(4)
    expect(stats.chunkSize?.min).toBe(80)
    expect(stats.chunkSize?.max).toBe(2000)
    expect(stats.chunkSize?.median).toBe(210)
    expect(stats.chunkSize?.buckets.reduce((sum, bucket) => sum + bucket.count, 0)).toBe(4)
    expect(stats.chunkSize?.buckets.find((bucket) => bucket.label === '1800+')?.count).toBe(1)
  })

  it('没有任何分块时返回 null，而不是造一组 0', async () => {
    if (schema === null) return
    const emptyKb = '41000000-0000-4000-8000-000000000004'
    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status) VALUES ($1, 'empty', 'active')`,
      [emptyKb]
    )

    const stats = await new KnowledgeService({ pool, schema }).knowledgeBaseStats(emptyKb)

    expect(stats.chunkSize).toBeNull()
  })
})
