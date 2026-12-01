import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import type { KnowledgeIndexBuilder } from '../src/modules/retrieval/pg/index-builder.js'
import { createAIndexBuilder } from '../src/modules/knowledge/a-index-builder.js'
import {
  createIsolatedKnowledgeSchema,
  dropIsolatedKnowledgeSchema
} from './knowledge.schema-fixture.js'

const pool = new Pool({ connectionString: DEFAULT_PG_URL, max: 2 })
let schema: string | null = null

beforeAll(async () => {
  try {
    await pool.query('SELECT 1')
  } catch {
    schema = null
    return
  }
  schema = await createIsolatedKnowledgeSchema(pool, 'kore_iv_revision')
})

afterAll(async () => {
  if (schema !== null) await dropIsolatedKnowledgeSchema(pool, schema)
  await pool.end()
})

function stubIndexBuilder(total: number): KnowledgeIndexBuilder {
  return {
    buildKnowledgeIndex: vi.fn(async () => ({
      kbId: 'kb',
      indexVersionId: 'iv',
      provider: 'stub',
      fingerprint: 'stub:1024',
      dimensions: 1024,
      total,
      embedded: total,
      skipped: 0,
      batches: 1,
      dimensionRecreated: false
    }))
  } as unknown as KnowledgeIndexBuilder
}

describe('AINDEX-002 索引清单跟随重建后的真实 revision', () => {
  it('重建后清单行指向文档当前 revision，而不是重建前的旧 revision', async () => {
    if (schema === null) return
    const kbId = randomUUID()
    const docId = randomUUID()
    const ivId = randomUUID()
    const staleRevisionId = randomUUID()
    const activeRevisionId = randomUUID()

    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status, current_index_version_id)
       VALUES ($1, '清单库', 'active', $2)`,
      [kbId, ivId]
    )
    await pool.query(
      `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label) VALUES ($1, $2, 'v1')`,
      [ivId, kbId]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents
         (id, knowledge_base_id, name, ext, status, active_revision_id)
       VALUES ($1, $2, '重建.md', 'md', 'indexed', $3)`,
      [docId, kbId, activeRevisionId]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
       VALUES ($1, $2, 0), ($3, $2, 1)`,
      [staleRevisionId, docId, activeRevisionId]
    )
    await pool.query(
      `INSERT INTO ${schema}.index_version_items (index_version_id, document_id, revision_id)
       VALUES ($1, $2, $3)`,
      [ivId, docId, staleRevisionId]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_chunks
         (id, document_id, revision_id, index_version_id, knowledge_base_id, content, sequence)
       VALUES ($1, $2, $3, $4, $5, '重建后的片段', 0)`,
      [randomUUID(), docId, activeRevisionId, ivId, kbId]
    )

    const port = createAIndexBuilder({ pool, schema, indexBuilder: stubIndexBuilder(1) })
    const result = await port.buildIndex(kbId, [])

    expect(result.status).toBe('ready')
    const item = await pool.query(
      `SELECT revision_id FROM ${schema}.index_version_items
        WHERE index_version_id = $1 AND document_id = $2`,
      [ivId, docId]
    )
    expect(item.rows).toHaveLength(1)
    expect(item.rows[0].revision_id).toBe(activeRevisionId)
  })
})
