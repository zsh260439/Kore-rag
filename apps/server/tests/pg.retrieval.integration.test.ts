import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Pool } from 'pg'
import { createPgPool } from '../src/modules/retrieval/pg/pg-connection.js'
import { PgRetrievalPort } from '../src/modules/retrieval/pg/pg-retrieval-port.js'
import type { KnowledgeSearchQuery } from '../src/modules/retrieval/retrieval.types.js'

const CONNECTION_STRING =
  process.env.KORE_PG_URL ?? 'postgres://postgres:postgres@localhost:5433/KoreAi'
const SCHEMA = 'kore_rag_test'

const UUIDS = {
  kb1: '11111111-1111-1111-1111-111111111111',
  kb2: '22222222-2222-2222-2222-222222222222',
  idx7: '33333333-3333-3333-3333-333333333333',
  idx9: '44444444-4444-4444-4444-444444444444',
  d1: 'a1111111-1111-1111-1111-111111111111',
  d2: 'a2222222-2222-2222-2222-222222222222',
  d3: 'a3333333-3333-3333-3333-333333333333',
  r1: 'b1111111-1111-1111-1111-111111111111',
  r2: 'b2222222-2222-2222-2222-222222222222',
  r3: 'b3333333-3333-3333-3333-333333333333',
  c1: 'c1111111-1111-1111-1111-111111111111',
  c2: 'c2222222-2222-2222-2222-222222222222',
  c3: 'c3333333-3333-3333-3333-333333333333',
  c4: 'c4444444-4444-4444-4444-444444444444',
  c5: 'c5555555-5555-5555-5555-555555555555',
  c6: 'c6666666-6666-6666-6666-666666666666'
}

const QUERY_VECTOR = [1, 0, 0, 0, 0, 0, 0, 0]
const FAR_VECTOR = [0, 1, 0, 0, 0, 0, 0, 0]

let pool: Pool
let port: PgRetrievalPort
let dbAvailable = false

function searchQuery(overrides: Partial<KnowledgeSearchQuery> = {}): KnowledgeSearchQuery {
  return {
    query: '冷链药品运输温度',
    kbIds: [UUIDS.kb1],
    documentIds: [],
    indexVersions: [UUIDS.idx7],
    limit: 10,
    ...overrides
  }
}

async function seed(db: Pool): Promise<void> {
  await db.query('INSERT INTO kore_rag_test.knowledge_bases (id, name) VALUES ($1, $2), ($3, $4)', [
    UUIDS.kb1,
    '知识库一',
    UUIDS.kb2,
    '知识库二'
  ])
  await db.query(
    'INSERT INTO kore_rag_test.index_versions (id, knowledge_base_id, label) VALUES ($1, $2, $3), ($4, $2, $5)',
    [UUIDS.idx7, UUIDS.kb1, 'idx-7', UUIDS.idx9, 'idx-9']
  )
  await db.query(
    'INSERT INTO kore_rag_test.knowledge_documents (id, knowledge_base_id, name, ext, status, deleted_at, active_revision_id) VALUES ($1, $2, $3, $4, $5, $6, NULL), ($7, $2, $8, $4, $5, $9, NULL), ($10, $2, $11, $4, $5, NULL, NULL)',
    [
      UUIDS.d1, UUIDS.kb1, '冷链药品储运规范.md', 'md', 'indexed', null,
      UUIDS.d2, '已删除旧版.md', new Date().toISOString(),
      UUIDS.d3, '冷藏车作业指导.md'
    ]
  )
  await db.query(
    'INSERT INTO kore_rag_test.knowledge_document_revisions (id, document_id, source_hash, chunk_count) VALUES ($1, $2, $3, 1), ($4, $5, $6, 1), ($7, $5, $8, 1)',
    [UUIDS.r1, UUIDS.d1, 'h-r1', UUIDS.r2, UUIDS.d3, 'h-r2', UUIDS.r3, 'h-r3']
  )
  await db.query('UPDATE kore_rag_test.knowledge_documents SET active_revision_id = $1 WHERE id = $2', [UUIDS.r1, UUIDS.d1])
  await db.query('UPDATE kore_rag_test.knowledge_documents SET active_revision_id = $1 WHERE id = $2', [UUIDS.r2, UUIDS.d3])

  const chunks = [
    { id: UUIDS.c1, documentId: UUIDS.d1, revisionId: UUIDS.r1, indexVersionId: UUIDS.idx7, knowledgeBaseId: UUIDS.kb1, name: '冷链药品储运规范.md', section: '2.1 温度要求', content: '冷链药品运输温度必须保持在 2-8 摄氏度', tags: ['temperature'], embedding: QUERY_VECTOR },
    { id: UUIDS.c2, documentId: UUIDS.d1, revisionId: UUIDS.r1, indexVersionId: UUIDS.idx7, knowledgeBaseId: UUIDS.kb1, name: '冷链药品储运规范.md', section: '2.2 运输时长', content: '冷链药品运输温度超过 24 小时需复核箱内记录', tags: ['temperature', 'duration'], embedding: QUERY_VECTOR },
    { id: UUIDS.c3, documentId: UUIDS.d1, revisionId: UUIDS.r1, indexVersionId: UUIDS.idx7, knowledgeBaseId: UUIDS.kb2, name: '另一知识库说明.md', section: '1', content: '另一知识库记录冷链药品运输温度的说明', tags: [], embedding: QUERY_VECTOR },
    { id: UUIDS.c4, documentId: UUIDS.d1, revisionId: UUIDS.r1, indexVersionId: UUIDS.idx9, knowledgeBaseId: UUIDS.kb1, name: '索引九版本段落.md', section: '1', content: '索引九版本下冷链药品运输温度段落', tags: [], embedding: QUERY_VECTOR },
    { id: UUIDS.c5, documentId: UUIDS.d2, revisionId: UUIDS.r1, indexVersionId: UUIDS.idx7, knowledgeBaseId: UUIDS.kb1, name: '已删除旧版.md', section: '旧版', content: '已删除文档中的冷链药品运输温度段落', tags: [], embedding: QUERY_VECTOR },
    { id: UUIDS.c6, documentId: UUIDS.d3, revisionId: UUIDS.r3, indexVersionId: UUIDS.idx7, knowledgeBaseId: UUIDS.kb1, name: '冷藏车作业指导.md', section: '1 预冷', content: '旧修订版本的预冷段落', tags: [], embedding: FAR_VECTOR }
  ]

  for (const chunk of chunks) {
    await db.query(
      `INSERT INTO kore_rag_test.knowledge_chunks
        (id, document_id, revision_id, index_version_id, knowledge_base_id, document_name, ext, section_path, content, document_role, tags, embedding)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::vector)`,
      [
        chunk.id, chunk.documentId, chunk.revisionId, chunk.indexVersionId, chunk.knowledgeBaseId,
        chunk.name, 'md', chunk.section, chunk.content, 'spec', JSON.stringify(chunk.tags),
        `[${chunk.embedding.join(',')}]`
      ]
    )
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
  const schemaSql = readFileSync(fileURLToPath(new URL('../src/modules/retrieval/pg/test-schema.sql', import.meta.url)), 'utf8')
  await pool.query(schemaSql)
  await seed(pool)
  port = new PgRetrievalPort({ pool, embed: async () => QUERY_VECTOR, schema: SCHEMA })
})

afterAll(async () => {
  if (dbAvailable) {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`)
  }
  await pool.end()
})

describe('T-15 真实 PG 检索端口（scope / active / manifest 过滤）', () => {
  it('BM25 通道：只命中同 KB、同索引版本、活跃文档当前修订的片段', async () => {
    if (!dbAvailable) return
    const rows = await port.bm25(searchQuery())
    expect(rows.map((row) => row.chunkId).sort()).toEqual([UUIDS.c1, UUIDS.c2])
  })

  it('向量通道：同样按 scope 过滤，近邻只返回 c1/c2', async () => {
    if (!dbAvailable) return
    const rows = await port.vector(searchQuery())
    expect(rows.map((row) => row.chunkId).sort()).toEqual([UUIDS.c1, UUIDS.c2])
  })

  it('documentIds 收窄：指定无匹配文档时为空', async () => {
    if (!dbAvailable) return
    const rows = await port.bm25(searchQuery({ documentIds: [UUIDS.d3] }))
    expect(rows).toEqual([])
  })

  it('KB 过滤双向生效：请求 kb2 只返回 kb2 片段 c3', async () => {
    if (!dbAvailable) return
    const rows = await port.bm25(searchQuery({ kbIds: [UUIDS.kb2] }))
    expect(rows.map((row) => row.chunkId)).toEqual([UUIDS.c3])
  })
})
