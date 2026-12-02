import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'
import {
  createIsolatedKnowledgeSchema,
  dropIsolatedKnowledgeSchema,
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
  schema = await createIsolatedKnowledgeSchema(pool, 'kore_building')
})

afterAll(async () => {
  if (schema !== null) await dropIsolatedKnowledgeSchema(pool, schema)
  await pool.end()
})

interface Seed {
  kbId: string
  docId: string
  v1: string
  v2: string
  rev1: string
  rev2: string
}

/** 当前 v1 有 1 块，构建中 v2 有 2 块；文档 active revision 暂指向构建版本。 */
async function seedBuildingKb(): Promise<Seed> {
  const seed = {
    kbId: randomUUID(),
    docId: randomUUID(),
    v1: randomUUID(),
    v2: randomUUID(),
    rev1: randomUUID(),
    rev2: randomUUID()
  }
  await pool.query(
    `INSERT INTO ${schema}.knowledge_bases
       (id, name, status, current_index_version_id, building_index_version_id)
     VALUES ($1, '构建口径库', 'active', $2, $3)`,
    [seed.kbId, seed.v1, seed.v2]
  )
  await pool.query(
    `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label)
     VALUES ($1, $3, 'v1'), ($2, $3, 'v2')`,
    [seed.v1, seed.v2, seed.kbId]
  )
  await pool.query(
    `INSERT INTO ${schema}.knowledge_documents
       (id, knowledge_base_id, name, ext, status, active_revision_id)
     VALUES ($1, $2, '构建源.md', 'md', 'pending', $3)`,
    [seed.docId, seed.kbId, seed.rev2]
  )
  await pool.query(
    `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
     VALUES ($1, $3, 1), ($2, $3, 2)`,
    [seed.rev1, seed.rev2, seed.docId]
  )
  await pool.query(
    `INSERT INTO ${schema}.index_version_items (index_version_id, document_id, revision_id)
     VALUES ($1, $2, $3)`,
    [seed.v1, seed.docId, seed.rev1]
  )
  await pool.query(
    `INSERT INTO ${schema}.knowledge_chunks
       (id, document_id, revision_id, index_version_id, knowledge_base_id, content, char_count, sequence)
     VALUES (gen_random_uuid(), $1, $2, $3, $5, '旧版本块', 4, 0),
            (gen_random_uuid(), $1, $4, $6, $5, '新版本块一', 5, 0),
            (gen_random_uuid(), $1, $4, $6, $5, '新版本块二', 5, 1)`,
    [seed.docId, seed.rev1, seed.v1, seed.rev2, seed.kbId, seed.v2]
  )
  return seed
}

describe('KNOWLEDGE-BUILDING 构建中版本口径', () => {
  it('数据库必须可用：构建口径用例不得静默跳过', () => {
    expect(schema).not.toBeNull()
  })

  it('构建期统计与文档详情统一指向 building 版本，清空后回到 current', async () => {
    if (schema === null) return
    const seed = await seedBuildingKb()
    const service = new KnowledgeService({ pool, schema })

    const stats = await service.knowledgeBaseStats(seed.kbId)
    expect(stats.chunkCount).toBe(2)
    expect(stats.currentIndexVersionId).toBe(seed.v2)

    const detail = await service.documentChunks(seed.kbId, seed.docId, null, 10)
    expect(detail.totalChunks).toBe(2)
    expect(detail.chunks).toHaveLength(2)
    expect(detail.currentIndexVersionId).toBe(seed.v2)

    // 回收站不参与重建：构建期间块数仍按当前版本算，不能被 building 版本冲成 0
    const trashDocId = randomUUID()
    const trashRev = randomUUID()
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents
         (id, knowledge_base_id, name, ext, status, active_revision_id, deleted_at)
       VALUES ($1, $2, '回收站源.md', 'md', 'indexed', $3, now())`,
      [trashDocId, seed.kbId, trashRev]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
       VALUES ($1, $2, 1)`,
      [trashRev, trashDocId]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_chunks
         (id, document_id, revision_id, index_version_id, knowledge_base_id, content, char_count, sequence)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, '回收站旧块', 5, 0)`,
      [trashDocId, trashRev, seed.v1, seed.kbId]
    )
    const trash = await service.listTrash(seed.kbId)
    expect(trash.find((doc) => doc.id === trashDocId)?.chunkCount).toBe(1)

    await service.clearStaleBuildMarkers()
    const back = await service.knowledgeBaseStats(seed.kbId)
    expect(back.chunkCount).toBe(1)
    expect(back.currentIndexVersionId).toBe(seed.v1)
  })

  it('启动清理把残留构建文档的回填当前版本绑定，不再永久待切分', async () => {
    if (schema === null) return
    const seed = await seedBuildingKb()
    const service = new KnowledgeService({ pool, schema })
    const failedDoc = randomUUID()
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents
         (id, knowledge_base_id, name, ext, status, active_revision_id)
       VALUES ($1, $2, '显式失败.md', 'md', 'failed', $3)`,
      [failedDoc, seed.kbId, seed.rev2]
    )

    const cleared = await service.clearStaleBuildMarkers()
    expect(cleared).toBeGreaterThanOrEqual(1)

    const pointer = await pool.query(
      `SELECT building_index_version_id FROM ${schema}.knowledge_bases WHERE id = $1`,
      [seed.kbId]
    )
    expect(pointer.rows[0].building_index_version_id).toBeNull()

    const doc = await pool.query(
      `SELECT active_revision_id, status FROM ${schema}.knowledge_documents WHERE id = $1`,
      [seed.docId]
    )
    expect(doc.rows[0].active_revision_id).toBe(seed.rev1)
    expect(doc.rows[0].status).toBe('indexed')

    const listed = (await service.listDocuments(seed.kbId)).find((doc) => doc.id === seed.docId)
    expect(listed?.status).toBe('indexed')
    expect(listed?.chunkCount).toBe(1)

    // failed 是显式失败，清理只重置构建中的 pending/processing，不能把它抹成 indexed
    const failed = await pool.query(
      `SELECT status FROM ${schema}.knowledge_documents WHERE id = $1`,
      [failedDoc]
    )
    expect(failed.rows[0].status).toBe('failed')
    const listedFailed = (await service.listDocuments(seed.kbId)).find((doc) => doc.id === failedDoc)
    expect(listedFailed?.status).toBe('failed')
  })
})
