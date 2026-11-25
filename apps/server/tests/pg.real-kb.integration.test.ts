import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Pool } from 'pg'
import { createPgPool } from '../src/modules/retrieval/pg/pg-connection.js'
import { PgRetrievalPort } from '../src/modules/retrieval/pg/pg-retrieval-port.js'
import type { KnowledgeSearchQuery } from '../src/modules/retrieval/retrieval.types.js'
import {
  DEFAULT_PG_URL,
  KORE_INDEX_VERSION_ID,
  KORE_KB_ID,
  KORE_SCHEMA
} from '../src/modules/retrieval/pg/kore-constants.js'
import { pruneStaleRevisions } from '../src/modules/retrieval/pg/prune-revisions.js'

const CONNECTION_STRING = process.env.KORE_PG_URL ?? DEFAULT_PG_URL

/** 测试专用种子 UUID（9 前缀），与入库脚本固定常量区分，afterAll 清理，不污染示例库数据。 */
const SEED = {
  kb: '90000000-0000-4000-8000-000000000001',
  indexVersion: '90000000-0000-4000-8000-000000000002',
  doc: '90000000-0000-4000-8000-000000000003',
  revision: '90000000-0000-4000-8000-000000000004',
  chunk: '90000000-0000-4000-8000-000000000005',
  staleRevision: '90000000-0000-4000-8000-000000000006',
  staleChunk: '90000000-0000-4000-8000-000000000007'
}

let pool: Pool
let port: PgRetrievalPort
let dbAvailable = false

function seedQuery(overrides: Partial<KnowledgeSearchQuery> = {}): KnowledgeSearchQuery {
  return {
    query: 'KOREPROBE 冷链 温度',
    kbIds: [SEED.kb],
    documentIds: [],
    indexVersions: [SEED.indexVersion],
    limit: 10,
    ...overrides
  }
}

beforeAll(async () => {
  pool = createPgPool(CONNECTION_STRING)
  try {
    await pool.query('SELECT 1')
    dbAvailable = true
  } catch {
    dbAvailable = false
    return
  }

  const schemaSql = readFileSync(
    fileURLToPath(new URL('../src/modules/retrieval/pg/schema.sql', import.meta.url)),
    'utf8'
  )
  await pool.query(schemaSql)

  await pool.query(
    `INSERT INTO ${KORE_SCHEMA}.knowledge_bases (id, name, status) VALUES ($1, $2, 'active') ON CONFLICT (id) DO NOTHING`,
    [SEED.kb, '集成测试临时库']
  )
  await pool.query(
    `INSERT INTO ${KORE_SCHEMA}.index_versions (id, knowledge_base_id, label) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
    [SEED.indexVersion, SEED.kb, 'probe-v1']
  )
  await pool.query(
    `INSERT INTO ${KORE_SCHEMA}.knowledge_documents (id, knowledge_base_id, name, ext, status, active_revision_id)
     VALUES ($1, $2, $3, 'md', 'indexed', NULL) ON CONFLICT (id) DO NOTHING`,
    [SEED.doc, SEED.kb, 'probe-测试文档.md']
  )
  await pool.query(
    `INSERT INTO ${KORE_SCHEMA}.knowledge_document_revisions (id, document_id, source_hash, chunk_count)
     VALUES ($1, $2, 'probe-hash', 1) ON CONFLICT (id) DO NOTHING`,
    [SEED.revision, SEED.doc]
  )
  await pool.query(
    `INSERT INTO ${KORE_SCHEMA}.knowledge_chunks
       (id, document_id, revision_id, index_version_id, knowledge_base_id, document_name, ext, section_path, content, document_role, tags, embedding)
     VALUES ($1, $2, $3, $4, $5, $6, 'md', $7, $8, 'spec', $9, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [
      SEED.chunk,
      SEED.doc,
      SEED.revision,
      SEED.indexVersion,
      SEED.kb,
      'probe-测试文档.md',
      '集成测试章节',
      'KOREPROBE 冷链药品运输温度要求测试片段',
      JSON.stringify(['probe'])
    ]
  )
  await pool.query(
    `INSERT INTO ${KORE_SCHEMA}.knowledge_document_revisions (id, document_id, source_hash, chunk_count)
     VALUES ($1, $2, 'probe-stale-hash', 1) ON CONFLICT (id) DO NOTHING`,
    [SEED.staleRevision, SEED.doc]
  )
  await pool.query(
    `INSERT INTO ${KORE_SCHEMA}.knowledge_chunks
       (id, document_id, revision_id, index_version_id, knowledge_base_id, document_name, ext, section_path, content, document_role, tags, embedding)
     VALUES ($1, $2, $3, $4, $5, $6, 'md', $7, $8, 'spec', $9, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [
      SEED.staleChunk,
      SEED.doc,
      SEED.staleRevision,
      SEED.indexVersion,
      SEED.kb,
      'probe-测试文档.md',
      '旧修订残留章节',
      '旧修订残留片段（应被 prune 清理）',
      JSON.stringify(['probe-stale'])
    ]
  )
  await pool.query(
    `UPDATE ${KORE_SCHEMA}.knowledge_documents SET active_revision_id = $2 WHERE id = $1`,
    [SEED.doc, SEED.revision]
  )

  port = new PgRetrievalPort({ pool, embed: async () => null, schema: KORE_SCHEMA })
})

afterAll(async () => {
  if (dbAvailable) {
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_chunks WHERE knowledge_base_id = $1`, [SEED.kb])
    await pool.query(`UPDATE ${KORE_SCHEMA}.knowledge_documents SET active_revision_id = NULL WHERE id = $1`, [SEED.doc])
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_document_revisions WHERE document_id = $1`, [SEED.doc])
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_documents WHERE id = $1`, [SEED.doc])
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.index_versions WHERE id = $1`, [SEED.indexVersion])
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_bases WHERE id = $1`, [SEED.kb])
  }
  await pool.end()
})

describe('D-32 真实 kore schema 检索路径', () => {
  it('BM25 通道命中种子片段并携带真实文档名；向量通道 embed=null 静默空返回', async () => {
    if (!dbAvailable) return
    const rows = await port.bm25(seedQuery())
    expect(rows).toHaveLength(1)
    expect(rows[0].chunkId).toBe(SEED.chunk)
    expect(rows[0].documentName).toBe('probe-测试文档.md')

    const vectorRows = await port.vector(seedQuery())
    expect(vectorRows).toEqual([])
  })

  it('scope 过滤：其他 KB / 索引版本不串库', async () => {
    if (!dbAvailable) return
    const other = await port.bm25(seedQuery({ kbIds: [KORE_KB_ID] }))
    expect(other.some((row) => row.chunkId === SEED.chunk)).toBe(false)
  })

  it('只读探测入库示例库：命中片段均带 documentName（不编造向量/数字）', async () => {
    if (!dbAvailable) return
    const rows = await port.bm25({
      query: '迁移 规范 契约',
      kbIds: [KORE_KB_ID],
      documentIds: [],
      indexVersions: [KORE_INDEX_VERSION_ID],
      limit: 10
    })
    console.log(`[real-kb probe] 示例库 BM25 命中 ${rows.length} 条`)
    for (const row of rows) {
      expect(row.documentName).toBeTruthy()
    }
  })

  it('pruneStaleRevisions 清理非活跃修订的旧片段与旧修订行，保留活跃修订', async () => {
    if (!dbAvailable) return
    const client = await pool.connect()
    try {
      await pruneStaleRevisions(client, KORE_SCHEMA, SEED.doc, SEED.revision)
      const chunks = await client.query(
        `SELECT revision_id FROM ${KORE_SCHEMA}.knowledge_chunks WHERE document_id = $1`,
        [SEED.doc]
      )
      const revisions = await client.query(
        `SELECT id FROM ${KORE_SCHEMA}.knowledge_document_revisions WHERE document_id = $1`,
        [SEED.doc]
      )
      expect(chunks.rows.map((row) => row.revision_id)).toEqual([SEED.revision])
      expect(revisions.rows.map((row) => row.id)).toEqual([SEED.revision])
    } finally {
      client.release()
    }
  })
})
