import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Pool } from 'pg'
import { randomUUID } from 'node:crypto'
import { DEFAULT_PG_URL, KORE_SCHEMA } from '../src/modules/retrieval/pg/kore-constants.js'
import { KnowledgeService, KnowledgeNotFoundError, IndexBuilderPendingError } from '../src/modules/knowledge/knowledge.service.js'
import { KnowledgeController } from '../src/modules/knowledge/knowledge.controller.js'

const CONNECTION_STRING = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
const SEED_KB = `9${randomUUID().slice(1)}`

let pool: Pool
let dbAvailable = false
let service: KnowledgeService
let controller: KnowledgeController

async function rawCounts(): Promise<{ kb: number; docs: number; chunks: number; ivs: number }> {
  const result = await pool.query(
    `SELECT
       (SELECT count(*)::int FROM ${KORE_SCHEMA}.knowledge_bases WHERE status <> 'deleted') AS kb,
       (SELECT count(*)::int FROM ${KORE_SCHEMA}.knowledge_documents WHERE deleted_at IS NULL) AS docs,
       (SELECT count(*)::int FROM ${KORE_SCHEMA}.knowledge_chunks) AS chunks,
       (SELECT count(*)::int FROM ${KORE_SCHEMA}.index_versions) AS ivs`
  )
  const row = result.rows[0] as Record<string, unknown>
  return { kb: Number(row.kb), docs: Number(row.docs), chunks: Number(row.chunks), ivs: Number(row.ivs) }
}

describe('Console 知识库端点（真实 kore 表计数）', () => {
  beforeAll(async () => {
    pool = new Pool({ connectionString: CONNECTION_STRING, max: 1 })
    try {
      await pool.query('SELECT 1')
      dbAvailable = true
    } catch {
      dbAvailable = false
      return
    }
    service = new KnowledgeService({ pool, schema: KORE_SCHEMA })
    controller = new KnowledgeController(service)
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_documents WHERE knowledge_base_id = $1`, [SEED_KB])
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_bases WHERE id = $1`, [SEED_KB])
  })

  afterAll(async () => {
    if (!dbAvailable) return
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_documents WHERE knowledge_base_id = $1`, [SEED_KB])
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_bases WHERE id = $1`, [SEED_KB])
    await pool.end()
  })

  it('GET /api/console/stats：聚合计数与直连 SQL 一致，空桶为 0', async () => {
    if (!dbAvailable) return
    const httpRes = await controller.consoleStats()
    expect(httpRes.status).toBe(200)
    const stats = httpRes.body as {
      knowledgeBaseCount: number
      documentCount: number
      chunkCount: number
      indexVersionCount: number
      documents: { indexed: number; processing: number; failed: number }
    }
    const raw = await rawCounts()
    expect(stats.knowledgeBaseCount).toBe(raw.kb)
    expect(stats.documentCount).toBe(raw.docs)
    expect(stats.chunkCount).toBe(raw.chunks)
    expect(stats.indexVersionCount).toBe(raw.ivs)
    expect(Number.isInteger(stats.documents.indexed)).toBe(true)
    expect(Number.isInteger(stats.documents.processing)).toBe(true)
    expect(Number.isInteger(stats.documents.failed)).toBe(true)
  })

  it('KB CRUD + 文档列表 / 上传：种子 KB 往返真实落库，空库计数为 0', async () => {
    if (!dbAvailable) return

    const created = await controller.createKb({ name: '测试种子知识库' })
    expect(created.status).toBe(201)
    const createdBody = created.body as { knowledgeBase: { id: string; name: string } }
    // 用固定种子 ID 便于清理：直接在服务层改名以对齐种子 ID
    await pool.query(`UPDATE ${KORE_SCHEMA}.knowledge_bases SET id = $2 WHERE id = $1`, [createdBody.knowledgeBase.id, SEED_KB])

    const list = await controller.listKbs()
    const listBody = list.body as { knowledgeBases: Array<{ id: string; name: string }> }
    expect(listBody.knowledgeBases.some((item) => item.id === SEED_KB)).toBe(true)

    const emptyStats = await controller.kbStats(SEED_KB)
    expect(emptyStats.status).toBe(200)
    const emptyBody = emptyStats.body as {
      documentCount: number
      chunkCount: number
      indexVersionCount: number
      indexVersions: unknown[]
      documents: { deleted: number }
    }
    expect(emptyBody.documentCount).toBe(0)
    expect(emptyBody.chunkCount).toBe(0)
    expect(emptyBody.indexVersionCount).toBe(0)
    expect(emptyBody.indexVersions).toEqual([])

    const uploaded = await controller.uploadDocument(SEED_KB, { name: '冷链规范.md', sizeBytes: 2048 })
    expect(uploaded.status).toBe(201)

    const docs = await controller.listDocuments(SEED_KB)
    const docsBody = docs.body as { documents: Array<{ name: string; status: string; chunkCount: number }> }
    expect(docsBody.documents).toHaveLength(1)
    expect(docsBody.documents[0]).toMatchObject({ name: '冷链规范.md', status: 'dirty', chunkCount: 0 })

    const renamed = await controller.renameKb(SEED_KB, { name: '测试种子知识库-改名' })
    expect(renamed.status).toBe(200)
    const renamedBody = renamed.body as { knowledgeBase: { name: string } }
    expect(renamedBody.knowledgeBase.name).toBe('测试种子知识库-改名')

    const removed = await controller.deleteKb(SEED_KB)
    expect(removed.status).toBe(200)
  })

  it('未知 KB 返回 404 NOT_FOUND；既有 KB 未接构建端口返回 501 INDEX_BUILD_PENDING', async () => {
    if (!dbAvailable) return
    const missing = await controller.kbStats('99999999-0000-4000-8000-000000000099')
    expect(missing.status).toBe(404)
    expect((missing.body as { code: string }).code).toBe('NOT_FOUND')

    await expect(service.knowledgeBaseStats('99999999-0000-4000-8000-000000000099')).rejects.toBeInstanceOf(KnowledgeNotFoundError)

    const pendingKb = `9${randomUUID().slice(1)}`
    await pool.query(`INSERT INTO ${KORE_SCHEMA}.knowledge_bases (id, name, status) VALUES ($1, '待接构建临时库', 'active')`, [pendingKb])
    try {
      await expect(service.buildIndex(pendingKb, [])).rejects.toBeInstanceOf(IndexBuilderPendingError)
    } finally {
      await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_bases WHERE id = $1`, [pendingKb])
    }
  })
})
