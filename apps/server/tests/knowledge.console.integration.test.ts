import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Pool } from 'pg'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_PG_URL, KORE_SCHEMA } from '../src/modules/retrieval/pg/kore-constants.js'
import { KnowledgeService, KnowledgeNotFoundError, IndexBuilderPendingError } from '../src/modules/knowledge/knowledge.service.js'
import { KnowledgeController } from '../src/modules/knowledge/knowledge.controller.js'
import type { ChunkRow, RetrievalPort } from '../src/modules/retrieval/retrieval.types.js'
import { createIsolatedKnowledgeSchema, dropIsolatedKnowledgeSchema } from './knowledge.schema-fixture.js'

const CONNECTION_STRING = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
const SEED_KB = `9${randomUUID().slice(1)}`
const UPLOAD_ROOT = mkdtempSync(join(tmpdir(), 'kore-upload-'))

let pool: Pool
let dbAvailable = false
let service: KnowledgeService
let controller: KnowledgeController
let lastBm25Query: { kbIds: string[]; indexVersions: string[]; limit: number } | null = null

/** 命中测试只验证接线与 scope 透传，分数来自端口返回值，不在服务层二次计算。 */
function createStubRetrievalPort(): RetrievalPort {
  const row: ChunkRow = {
    chunkId: 'c-1',
    documentId: 'd-1',
    revisionId: 'r-1',
    indexVersionId: 'iv-1',
    knowledgeBaseId: 'kb-1',
    documentName: '冷链规范.md',
    ext: 'md',
    page: 3,
    section: '温控',
    content: '冷藏车厢温度应保持在 2-8 摄氏度',
    documentRole: null,
    tags: [],
    bm25Score: 0.75,
    vectorDistance: null,
    deletedAt: null
  }
  return {
    async bm25(query) {
      lastBm25Query = { kbIds: query.kbIds, indexVersions: query.indexVersions, limit: query.limit }
      return [row]
    },
    async vector() {
      return []
    }
  }
}

const createIsolatedSchema = () => createIsolatedKnowledgeSchema(pool, 'kore_knowledge_stats')
const dropIsolatedSchema = (schema: string) => dropIsolatedKnowledgeSchema(pool, schema)

describe('Console 知识库端点（真实 kore 表计数）', () => {
  beforeAll(async () => {
    process.env.KORE_UPLOAD_ROOT = UPLOAD_ROOT
    pool = new Pool({ connectionString: CONNECTION_STRING, max: 1 })
    try {
      await pool.query('SELECT 1')
      dbAvailable = true
    } catch {
      dbAvailable = false
      return
    }
    service = new KnowledgeService({ pool, schema: KORE_SCHEMA, retrieval: createStubRetrievalPort() })
    controller = new KnowledgeController(service)
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_documents WHERE knowledge_base_id = $1`, [SEED_KB])
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.index_versions WHERE knowledge_base_id = $1`, [SEED_KB])
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_bases WHERE id = $1`, [SEED_KB])
  })

  it('数据库必须可用：集成断言不得静默跳过', () => {
    // 库不可用时整套集成会全绿，等于没有测试；这里显式失败。
    expect(dbAvailable).toBe(true)
  })

  afterAll(async () => {
    if (!dbAvailable) return
    await pool.query(
      `DELETE FROM ${KORE_SCHEMA}.index_version_items WHERE document_id IN
         (SELECT id FROM ${KORE_SCHEMA}.knowledge_documents WHERE knowledge_base_id = $1)`,
      [SEED_KB]
    )
    await pool.query(
      `UPDATE ${KORE_SCHEMA}.knowledge_documents SET active_revision_id = NULL WHERE knowledge_base_id = $1`,
      [SEED_KB]
    )
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_chunks WHERE knowledge_base_id = $1`, [SEED_KB])
    await pool.query(
      `DELETE FROM ${KORE_SCHEMA}.knowledge_document_revisions WHERE document_id IN
         (SELECT id FROM ${KORE_SCHEMA}.knowledge_documents WHERE knowledge_base_id = $1)`,
      [SEED_KB]
    )
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_documents WHERE knowledge_base_id = $1`, [SEED_KB])
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.index_versions WHERE knowledge_base_id = $1`, [SEED_KB])
    await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_bases WHERE id = $1`, [SEED_KB])
    await pool.end()
    delete process.env.KORE_UPLOAD_ROOT
    rmSync(UPLOAD_ROOT, { recursive: true, force: true })
  })

  it('KB CRUD + 文档列表 / 上传：种子 KB 往返真实落库，空库计数为 0', async () => {
    if (!dbAvailable) return

    const created = await controller.createKb({ name: '测试种子知识库', description: '种子库描述' })
    expect(created.status).toBe(201)
    const createdBody = created.body as {
      knowledgeBase: { id: string; name: string; description: string | null }
    }
    expect(createdBody.knowledgeBase.description).toBe('种子库描述')
    // 用固定种子 ID 便于清理：直接在服务层改名以对齐种子 ID
    await pool.query(`UPDATE ${KORE_SCHEMA}.knowledge_bases SET id = $2 WHERE id = $1`, [createdBody.knowledgeBase.id, SEED_KB])

    const list = await controller.listKbs()
    const listBody = list.body as {
      knowledgeBases: Array<{ id: string; name: string; description: string | null }>
    }
    expect(listBody.knowledgeBases.find((item) => item.id === SEED_KB)?.description).toBe('种子库描述')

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

    const uploaded = await controller.uploadDocument(
      SEED_KB,
      '冷链规范.md',
      Buffer.from('# 冷链规范\n\n温度控制在 2 到 8 摄氏度。', 'utf8')
    )
    expect(uploaded.status).toBe(201)

    const docs = await controller.listDocuments(SEED_KB)
    const docsBody = docs.body as { documents: Array<{ name: string; status: string; chunkCount: number }> }
    expect(docsBody.documents).toHaveLength(1)
    // 上传即索引：状态与块数都来自真实片段，不是登记时写死的值
    expect(docsBody.documents[0]).toMatchObject({ name: '冷链规范.md', status: 'indexed' })
    expect(docsBody.documents[0].chunkCount).toBeGreaterThan(0)

    const renamed = await controller.updateKb(SEED_KB, {
      name: '测试种子知识库-改名',
      description: '改后的描述'
    })
    expect(renamed.status).toBe(200)
    const renamedBody = renamed.body as { knowledgeBase: { name: string; description: string | null } }
    expect(renamedBody.knowledgeBase.name).toBe('测试种子知识库-改名')
    expect(renamedBody.knowledgeBase.description).toBe('改后的描述')

    // 只改名称时描述保持不变，避免 PATCH 部分字段覆盖整行。
    const onlyName = await controller.updateKb(SEED_KB, { name: '只改名' })
    expect((onlyName.body as { knowledgeBase: { description: string | null } }).knowledgeBase.description).toBe('改后的描述')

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

  it('文档软删除 / 回收站 / 恢复，以及命中测试复用检索端口', async () => {
    if (!dbAvailable) return
    const created = await controller.createKb({ name: '回收站测试库' })
    const kbId = (created.body as { knowledgeBase: { id: string } }).knowledgeBase.id
    try {
      const uploaded = await controller.uploadDocument(
        kbId,
        '温控规范.md',
        Buffer.from('# 温控规范\n\n冷冻区不高于零下 18 摄氏度。', 'utf8')
      )
      const documentId = (uploaded.body as { document: { id: string } }).document.id

      const removed = await controller.deleteDocument(kbId, documentId)
      expect(removed.status).toBe(200)

      const active = await controller.listDocuments(kbId)
      expect((active.body as { documents: unknown[] }).documents).toEqual([])

      const trash = await controller.listTrash(kbId)
      const trashDocs = (trash.body as { documents: Array<{ id: string; name: string; deletedAt: string }> }).documents
      expect(trashDocs.map((doc) => doc.id)).toEqual([documentId])
      expect(trashDocs[0].deletedAt).not.toBe('')

      // 重复删除已删除文档：诚实 404，不静默成功。
      const twice = await controller.deleteDocument(kbId, documentId)
      expect(twice.status).toBe(404)

      const restored = await controller.restoreDocument(kbId, documentId)
      expect(restored.status).toBe(200)
      expect(restored.body).toMatchObject({ documentId, restored: true })
      expect((await controller.listTrash(kbId)).body).toMatchObject({ documents: [] })
      const back = await controller.listDocuments(kbId)
      expect((back.body as { documents: Array<{ id: string }> }).documents.map((doc) => doc.id)).toEqual([
        documentId
      ])

      // 恢复一个仍 active 的文档：诚实 404，不静默成功。
      expect((await controller.restoreDocument(kbId, documentId)).status).toBe(404)
      // 恢复不存在的文档：404。
      expect((await controller.restoreDocument(kbId, randomUUID())).status).toBe(404)

      // 无索引版本（新建但从未上传）时命中测试返回空命中，不伪造分数。
      const bareKb = (await controller.createKb({ name: '空库-无版本' })).body as {
        knowledgeBase: { id: string }
      }
      const emptySearch = await controller.search(bareKb.knowledgeBase.id, { query: '温控' })
      expect(emptySearch.status).toBe(200)
      expect((emptySearch.body as { hits: unknown[] }).hits).toEqual([])
      await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_bases WHERE id = $1`, [bareKb.knowledgeBase.id])

      // 上传已自动建索引版本，命中测试直接复用检索端口。
      const ivRow = await pool.query(
        `SELECT current_index_version_id AS id FROM ${KORE_SCHEMA}.knowledge_bases WHERE id = $1`,
        [kbId]
      )
      const ivId = String(ivRow.rows[0].id)
      const searched = await controller.search(kbId, { query: '温控', topK: 5 })
      expect(searched.status).toBe(200)
      const hits = (searched.body as { hits: Array<Record<string, unknown>> }).hits
      expect(hits).toEqual([
        {
          chunkId: 'c-1',
          documentId: 'd-1',
          documentName: '冷链规范.md',
          section: '温控',
          page: 3,
          content: '冷藏车厢温度应保持在 2-8 摄氏度',
          bm25Score: 0.75
        }
      ])
      // scope 必须带当前 KB 与最近索引版本，否则跨库串味。
      expect(lastBm25Query).toMatchObject({ kbIds: [kbId], indexVersions: [ivId], limit: 5 })
    } finally {
      await pool.query(
        `DELETE FROM ${KORE_SCHEMA}.index_version_items WHERE index_version_id IN
           (SELECT id FROM ${KORE_SCHEMA}.index_versions WHERE knowledge_base_id = $1)`,
        [kbId]
      )
      await pool.query(
        `DELETE FROM ${KORE_SCHEMA}.knowledge_chunks WHERE knowledge_base_id = $1`,
        [kbId]
      )
      await pool.query(
        `UPDATE ${KORE_SCHEMA}.knowledge_documents SET active_revision_id = NULL WHERE knowledge_base_id = $1`,
        [kbId]
      )
      await pool.query(
        `DELETE FROM ${KORE_SCHEMA}.knowledge_document_revisions WHERE document_id IN
           (SELECT id FROM ${KORE_SCHEMA}.knowledge_documents WHERE knowledge_base_id = $1)`,
        [kbId]
      )
      await pool.query(
        `DELETE FROM ${KORE_SCHEMA}.index_versions WHERE knowledge_base_id = $1`,
        [kbId]
      )
      await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_documents WHERE knowledge_base_id = $1`, [kbId])
      await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_bases WHERE id = $1`, [kbId])
    }
  })

  it('统计只取当前 IndexVersion 的 active revision，不累计历史版本或软删文档', async () => {
    if (!dbAvailable) return
    const isolatedSchema = await createIsolatedSchema()
    const kbId = randomUUID()
    const docA = randomUUID()
    const docB = randomUUID()
    const docDeleted = randomUUID()
    const revA = randomUUID()
    const revAStale = randomUUID()
    const revB = randomUUID()
    const revDeleted = randomUUID()
    const ivOld = randomUUID()
    const ivNew = randomUUID()

    try {
      const isolatedService = new KnowledgeService({ pool, schema: isolatedSchema })
      const isolatedController = new KnowledgeController(isolatedService)
      const empty = await isolatedController.consoleStats()
      expect(empty.status).toBe(200)
      expect(empty.body).toMatchObject({
        knowledgeBaseCount: 0,
        documentCount: 0,
        chunkCount: 0,
        indexVersionCount: 0,
        documents: { indexed: 0, processing: 0, failed: 0 }
      })

      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_bases (id, name, status) VALUES ($1, '统计口径测试库', 'active')`,
        [kbId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_documents
           (id, knowledge_base_id, name, ext, status, deleted_at, created_at)
         VALUES ($1, $2, 'a.md', 'md', 'indexed', NULL, now() - interval '1 hour'),
                ($3, $2, 'b.md', 'md', 'indexed', NULL, now()),
                ($4, $2, 'deleted.md', 'md', 'indexed', now(), now())`,
        [docA, kbId, docB, docDeleted]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_document_revisions (id, document_id, chunk_count)
         VALUES ($1, $2, 3), ($3, $2, 1), ($4, $5, 1), ($6, $7, 1)`,
        [revA, docA, revAStale, revB, docB, revDeleted, docDeleted]
      )
      await pool.query(
        `UPDATE ${isolatedSchema}.knowledge_documents SET active_revision_id = $2 WHERE id = $1`,
        [docA, revA]
      )
      await pool.query(
        `UPDATE ${isolatedSchema}.knowledge_documents SET active_revision_id = $2 WHERE id = $1`,
        [docB, revB]
      )
      await pool.query(
        `UPDATE ${isolatedSchema}.knowledge_documents SET active_revision_id = $2 WHERE id = $1`,
        [docDeleted, revDeleted]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.index_versions (id, knowledge_base_id, label, created_at)
         VALUES ($1, $2, 'old', now() - interval '1 hour'), ($3, $2, 'new', now())`,
        [ivOld, kbId, ivNew]
      )

      const chunks = [
        [randomUUID(), docA, revA, ivOld, 'old version'],
        [randomUUID(), docA, revA, ivNew, 'current active'],
        [randomUUID(), docA, revAStale, ivNew, 'stale revision'],
        [randomUUID(), docB, revB, ivNew, 'doc b'],
        [randomUUID(), docDeleted, revDeleted, ivNew, 'deleted doc']
      ] as const
      for (const [id, documentId, revisionId, indexVersionId, content] of chunks) {
        await pool.query(
          `INSERT INTO ${isolatedSchema}.knowledge_chunks
             (id, document_id, revision_id, index_version_id, knowledge_base_id, content)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [id, documentId, revisionId, indexVersionId, kbId, content]
        )
      }

      const overview = await isolatedController.consoleStats()
      expect(overview.status).toBe(200)
      expect(overview.body).toMatchObject({
        knowledgeBaseCount: 1,
        documentCount: 2,
        chunkCount: 2,
        indexVersionCount: 2,
        documents: { indexed: 2, processing: 0, failed: 0 }
      })

      const stats = await isolatedService.knowledgeBaseStats(kbId)
      expect(stats.documentCount).toBe(2)
      expect(stats.chunkCount).toBe(2)
      expect(stats.indexVersionCount).toBe(2)
      expect(stats.documents).toMatchObject({ indexed: 2, deleted: 1 })
      expect(stats.averageChunks).toBe(1)
      expect(stats.readyPercent).toBe(100)

      const docs = await isolatedService.listDocuments(kbId)
      // a.md 早一小时创建：既断言按创建时间升序，也不依赖随机 UUID 兜底顺序。
      expect(docs.map((doc) => doc.name)).toEqual(['a.md', 'b.md'])
      expect(docs.find((doc) => doc.name === 'a.md')?.chunkCount).toBe(1)
      expect(docs.find((doc) => doc.name === 'b.md')?.chunkCount).toBe(1)

      const trash = await isolatedService.listTrash(kbId)
      expect(trash.map((doc) => doc.name)).toEqual(['deleted.md'])
      expect(trash.find((doc) => doc.name === 'deleted.md')?.chunkCount).toBe(1)
    } finally {
      await dropIsolatedSchema(isolatedSchema)
    }
  })

  it('原文件只允许根目录内的普通文件', async () => {
    if (!dbAvailable) return
    const root = mkdtempSync(join(tmpdir(), 'kore-src-'))
    const previousRoot = process.env.KORE_SOURCE_ROOT
    process.env.KORE_SOURCE_ROOT = root
    const isolatedSchema = await createIsolatedSchema()
    const kbId = randomUUID()
    const docId = randomUUID()
    try {
      const isolatedService = new KnowledgeService({ pool, schema: isolatedSchema })
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_bases (id, name, status) VALUES ($1, '文件库', 'active')`,
        [kbId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_documents
           (id, knowledge_base_id, name, ext, status, source_path)
         VALUES ($1, $2, 'a.md', 'md', 'indexed', $3)`,
        [docId, kbId, root]
      )
      // 目录不是普通文件
      await expect(isolatedService.documentFile(kbId, docId)).rejects.toThrow()
      await pool.query(
        `UPDATE ${isolatedSchema}.knowledge_documents SET source_path = $2 WHERE id = $1`,
        [docId, join(root, 'missing.pdf')]
      )
      // 根目录内但文件不存在
      await expect(isolatedService.documentFile(kbId, docId)).rejects.toThrow()
      // 根目录外一律拒绝
      await pool.query(
        `UPDATE ${isolatedSchema}.knowledge_documents SET source_path = $2 WHERE id = $1`,
        [docId, join(root, '..', 'outside.pdf')]
      )
      await expect(isolatedService.documentFile(kbId, docId)).rejects.toThrow()
    } finally {
      if (previousRoot === undefined) delete process.env.KORE_SOURCE_ROOT
      else process.env.KORE_SOURCE_ROOT = previousRoot
      rmSync(root, { recursive: true, force: true })
      await dropIsolatedSchema(isolatedSchema)
    }
  })

  it('fileAvailable 以磁盘真实存在为准，路径在库里但文件被删则返回 false', async () => {
    if (!dbAvailable) return
    const root = mkdtempSync(join(tmpdir(), 'kore-src-'))
    const previousRoot = process.env.KORE_SOURCE_ROOT
    process.env.KORE_SOURCE_ROOT = root
    const isolatedSchema = await createIsolatedSchema()
    const kbId = randomUUID()
    const docId = randomUUID()
    const revId = randomUUID()
    const ivId = randomUUID()
    const filePath = join(root, 'a.md')
    try {
      writeFileSync(filePath, '正文')
      const isolatedService = new KnowledgeService({ pool, schema: isolatedSchema })
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_bases
           (id, name, status, current_index_version_id)
         VALUES ($1, '文件库', 'active', $2)`,
        [kbId, ivId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_documents
           (id, knowledge_base_id, name, ext, status, active_revision_id, source_path)
         VALUES ($1, $2, 'a.md', 'md', 'indexed', $3, $4)`,
        [docId, kbId, revId, filePath]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_document_revisions (id, document_id, chunk_count)
         VALUES ($1, $2, 0)`,
        [revId, docId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.index_versions (id, knowledge_base_id, label) VALUES ($1, $2, 'v1')`,
        [ivId, kbId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.index_version_items (index_version_id, document_id, revision_id)
         VALUES ($1, $2, $3)`,
        [ivId, docId, revId]
      )

      const withFile = await isolatedService.documentChunks(kbId, docId, null, 50)
      expect(withFile.documentFacts.fileAvailable).toBe(true)

      rmSync(filePath)
      const withoutFile = await isolatedService.documentChunks(kbId, docId, null, 50)
      expect(withoutFile.documentFacts.fileAvailable).toBe(false)
    } finally {
      if (previousRoot === undefined) delete process.env.KORE_SOURCE_ROOT
      else process.env.KORE_SOURCE_ROOT = previousRoot
      rmSync(root, { recursive: true, force: true })
      await dropIsolatedKnowledgeSchema(pool, isolatedSchema)
    }
  })

  it('平均分块与就绪率只按 ready 文档计算，processing 文档只进分母', async () => {
    if (!dbAvailable) return
    const isolatedSchema = await createIsolatedSchema()
    const kbId = randomUUID()
    const readyDoc = randomUUID()
    const processingDoc = randomUUID()
    const revId = randomUUID()
    const ivId = randomUUID()
    try {
      const isolatedService = new KnowledgeService({ pool, schema: isolatedSchema })
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_bases (id, name, status, current_index_version_id)
         VALUES ($1, '指标库', 'active', $2)`,
        [kbId, ivId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_documents
           (id, knowledge_base_id, name, ext, status)
         VALUES ($1, $3, 'ready.md', 'md', 'indexed'),
                ($2, $3, 'processing.md', 'md', 'processing')`,
        [readyDoc, processingDoc, kbId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_document_revisions (id, document_id, chunk_count)
         VALUES ($1, $2, 2)`,
        [revId, readyDoc]
      )
      await pool.query(
        `UPDATE ${isolatedSchema}.knowledge_documents SET active_revision_id = $2 WHERE id = $1`,
        [readyDoc, revId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.index_versions (id, knowledge_base_id, label) VALUES ($1, $2, 'v1')`,
        [ivId, kbId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.index_version_items (index_version_id, document_id, revision_id)
         VALUES ($1, $2, $3)`,
        [ivId, readyDoc, revId]
      )
      for (const sequence of [0, 1]) {
        await pool.query(
          `INSERT INTO ${isolatedSchema}.knowledge_chunks
             (id, document_id, revision_id, index_version_id, knowledge_base_id, content, sequence)
           VALUES ($1, $2, $3, $4, $5, '片段', $6)`,
          [randomUUID(), readyDoc, revId, ivId, kbId, sequence]
        )
      }

      const stats = await isolatedService.knowledgeBaseStats(kbId)
      // 2 块只来自 1 个 ready 文档；2 个 active 文档里 1 个 ready → 50%。
      expect(stats.averageChunks).toBe(2)
      expect(stats.readyPercent).toBe(50)
    } finally {
      await dropIsolatedSchema(isolatedSchema)
    }
  })

  it('文档详情分块按 sequence 游标分页，不重复不遗漏', async () => {
    if (!dbAvailable) return
    const isolatedSchema = await createIsolatedSchema()
    const kbId = randomUUID()
    const docId = randomUUID()
    const revId = randomUUID()
    const currentIvId = randomUUID()
    const staleIvId = randomUUID()
    const chunkIds = [
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      randomUUID(),
      randomUUID()
    ]
    try {
      const isolatedService = new KnowledgeService({ pool, schema: isolatedSchema })
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_bases
           (id, name, status, current_index_version_id)
         VALUES ($1, '分块分页库', 'active', $2)`,
        [kbId, currentIvId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_documents
           (id, knowledge_base_id, name, ext, status, active_revision_id)
         VALUES ($1, $2, 'paging.md', 'md', 'indexed', $3)`,
        [docId, kbId, revId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_document_revisions (id, document_id, chunk_count)
         VALUES ($1, $2, 3)`,
        [revId, docId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.index_versions (id, knowledge_base_id, label)
         VALUES ($1, $3, 'v1'), ($2, $3, 'v0')`,
        [currentIvId, staleIvId, kbId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.index_version_items (index_version_id, document_id, revision_id)
         VALUES ($1, $3, $4), ($2, $3, $4)`,
        [currentIvId, staleIvId, docId, revId]
      )
      // 两个分块同为 sequence 0，靠 id 决定先后；第三块在旧版本里，必须被 current pointer 排除。
      const sequences = [0, 0, 1]
      for (const [index, chunkId] of chunkIds.slice(0, 3).entries()) {
        await pool.query(
          `INSERT INTO ${isolatedSchema}.knowledge_chunks
             (id, document_id, revision_id, index_version_id, knowledge_base_id, content, sequence)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [chunkId, docId, revId, currentIvId, kbId, `第 ${index + 1} 块`, sequences[index]]
        )
      }
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_chunks
           (id, document_id, revision_id, index_version_id, knowledge_base_id, content, sequence)
         VALUES ($1, $2, $3, $4, $5, '旧版本片段', 0)`,
        [chunkIds[3], docId, revId, staleIvId, kbId]
      )

      const first = await isolatedService.documentChunks(kbId, docId, null, 2)
      expect(first.totalChunks).toBe(3)
      expect(first.chunks.map((chunk) => chunk.id)).toEqual([chunkIds[0], chunkIds[1]])
      expect(first.chunks[0]?.tokenCount).toBeNull()
      expect(first.nextCursor).not.toBeNull()

      const [sequence, id] = String(first.nextCursor).split(':')
      const second = await isolatedService.documentChunks(kbId, docId, { sequence: Number(sequence), id }, 2)
      expect(second.chunks.map((chunk) => chunk.id)).toEqual([chunkIds[2]])
      expect(second.nextCursor).toBeNull()

      // 入口边界：null body 与非字符串 cursor 返回 400，而不是落到 SQL 变 500。
      const isolatedController = new KnowledgeController(isolatedService)
      expect((await isolatedController.documentChunks(kbId, docId, null as never)).status).toBe(400)
      expect(
        (await isolatedController.documentChunks(kbId, docId, { cursor: 123 } as never)).status
      ).toBe(400)

      // 回滚只切换指针；不存在的版本返回 404。
      await isolatedService.setCurrentIndexVersion(kbId, staleIvId)
      const rolled = await isolatedService.listKnowledgeBases()
      expect(rolled.find((kb) => kb.id === kbId)?.currentIndexVersionId).toBe(staleIvId)
      await expect(isolatedService.setCurrentIndexVersion(kbId, randomUUID())).rejects.toThrow()
    } finally {
      await dropIsolatedSchema(isolatedSchema)
    }
  })

  it('索引版本登记表残留旧 revision 时，详情仍按文档当前 revision 返回分块', async () => {
    if (!dbAvailable) return
    const isolatedSchema = await createIsolatedSchema()
    const kbId = randomUUID()
    const docId = randomUUID()
    const staleRevId = randomUUID()
    const activeRevId = randomUUID()
    const ivId = randomUUID()
    const chunkId = randomUUID()
    try {
      const isolatedService = new KnowledgeService({ pool, schema: isolatedSchema })
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_bases
           (id, name, status, current_index_version_id)
         VALUES ($1, '残留绑定库', 'active', $2)`,
        [kbId, ivId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_documents
           (id, knowledge_base_id, name, ext, status, active_revision_id)
         VALUES ($1, $2, 'stale.md', 'md', 'indexed', $3)`,
        [docId, kbId, activeRevId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_document_revisions (id, document_id, chunk_count)
         VALUES ($1, $2, 0), ($3, $2, 1)`,
        [staleRevId, docId, activeRevId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.index_versions (id, knowledge_base_id, label) VALUES ($1, $2, 'v1')`,
        [ivId, kbId]
      )
      // 索引构建用的是 ON CONFLICT DO NOTHING：重建后登记行仍指向旧 revision。
      await pool.query(
        `INSERT INTO ${isolatedSchema}.index_version_items (index_version_id, document_id, revision_id)
         VALUES ($1, $2, $3)`,
        [ivId, docId, staleRevId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_chunks
           (id, document_id, revision_id, index_version_id, knowledge_base_id, content, sequence)
         VALUES ($1, $2, $3, $4, $5, '当前 revision 的块', 0)`,
        [chunkId, docId, activeRevId, ivId, kbId]
      )

      const detail = await isolatedService.documentChunks(kbId, docId, null, 50)
      expect(detail.totalChunks).toBe(1)
      expect(detail.chunks.map((chunk) => chunk.id)).toEqual([chunkId])
      expect(detail.originalText).toBe('当前 revision 的块')
    } finally {
      await dropIsolatedSchema(isolatedSchema)
    }
  })

  it('KB 列表的最近更新取 KB / 文档 / 索引版本的最近活动时间', async () => {
    if (!dbAvailable) return
    const isolatedSchema = await createIsolatedSchema()
    const withIndexId = randomUUID()
    const withDeletedDocId = randomUUID()
    const idleId = randomUUID()
    const liveDocLaterId = randomUUID()
    const selfLaterId = randomUUID()
    try {
      const isolatedService = new KnowledgeService({ pool, schema: isolatedSchema })
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_bases
           (id, name, status, created_at, updated_at)
         VALUES ($1, '有索引', 'active', '2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z'),
                ($2, '有删除', 'active', '2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z'),
                ($3, '无活动', 'active', '2026-11-01T00:00:00Z', '2026-11-03T00:00:00Z'),
                ($4, '文档更新', 'active', '2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z'),
                ($5, 'KB 更新', 'active', '2026-11-01T00:00:00Z', '2026-11-11T00:00:00Z')`,
        [withIndexId, withDeletedDocId, idleId, liveDocLaterId, selfLaterId]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.knowledge_documents
           (id, knowledge_base_id, name, ext, status, deleted_at, created_at, updated_at)
         VALUES ($1, $2, 'doc.md', 'md', 'indexed', NULL, '2026-11-04T00:00:00Z', '2026-11-05T00:00:00Z'),
                ($3, $4, 'deleted.md', 'md', 'indexed', '2026-11-07T00:00:00Z', '2026-11-04T00:00:00Z', '2026-11-07T00:00:00Z'),
                ($5, $6, 'live-later.md', 'md', 'indexed', NULL, '2026-11-08T00:00:00Z', '2026-11-10T00:00:00Z'),
                ($7, $8, 'self-later.md', 'md', 'indexed', NULL, '2026-11-08T00:00:00Z', '2026-11-10T00:00:00Z'),
                ($9, $6, 'live-older.md', 'md', 'indexed', NULL, '2026-11-03T00:00:00Z', '2026-11-04T00:00:00Z')`,
        [
          randomUUID(),
          withIndexId,
          randomUUID(),
          withDeletedDocId,
          randomUUID(),
          liveDocLaterId,
          randomUUID(),
          selfLaterId,
          randomUUID()
        ]
      )
      await pool.query(
        `INSERT INTO ${isolatedSchema}.index_versions (id, knowledge_base_id, label, created_at)
         VALUES ($1, $2, 'v1', '2026-11-09T00:00:00Z'),
                ($3, $4, 'v1', '2026-11-09T00:00:00Z'),
                ($5, $6, 'v1', '2026-11-09T00:00:00Z'),
                ($7, $2, 'v0', '2026-11-08T00:00:00Z')`,
        [
          randomUUID(),
          withIndexId,
          randomUUID(),
          liveDocLaterId,
          randomUUID(),
          selfLaterId,
          randomUUID()
        ]
      )

      const kbs = await isolatedService.listKnowledgeBases()
      // 五类来源各自胜出：索引版本、软删文档、无子项回退自身、活文档晚于索引版本、KB 自身晚于全部子项。
      expect(kbs.find((kb) => kb.id === withIndexId)?.updatedAt).toBe('2026-11-09T00:00:00.000Z')
      expect(kbs.find((kb) => kb.id === withDeletedDocId)?.updatedAt).toBe('2026-11-07T00:00:00.000Z')
      expect(kbs.find((kb) => kb.id === idleId)?.updatedAt).toBe('2026-11-03T00:00:00.000Z')
      expect(kbs.find((kb) => kb.id === liveDocLaterId)?.updatedAt).toBe('2026-11-10T00:00:00.000Z')
      expect(kbs.find((kb) => kb.id === selfLaterId)?.updatedAt).toBe('2026-11-11T00:00:00.000Z')
    } finally {
      await dropIsolatedSchema(isolatedSchema)
    }
  })

  it('命中测试参数边界：空检索词 / 越界 topK 返回 400', async () => {
    const empty = await controller.search(SEED_KB, { query: '   ' })
    expect(empty.status).toBe(400)
    const tooBig = await controller.search(SEED_KB, { query: '温控', topK: 51 })
    expect(tooBig.status).toBe(400)
    const zero = await controller.search(SEED_KB, { query: '温控', topK: 0 })
    expect(zero.status).toBe(400)
    const fraction = await controller.search(SEED_KB, { query: '温控', topK: 2.5 })
    expect(fraction.status).toBe(400)
  })

  it('检索端口未注入时命中测试返回 501 INDEX_BUILD_PENDING，不伪造空命中', async () => {
    if (!dbAvailable) return
    const created = await controller.createKb({ name: '未接检索端口库' })
    const kbId = (created.body as { knowledgeBase: { id: string } }).knowledgeBase.id
    try {
      const bare = new KnowledgeController(new KnowledgeService({ pool, schema: KORE_SCHEMA }))
      const res = await bare.search(kbId, { query: '温控' })
      expect(res.status).toBe(501)
      expect((res.body as { code: string }).code).toBe('INDEX_BUILD_PENDING')
    } finally {
      await pool.query(`DELETE FROM ${KORE_SCHEMA}.knowledge_bases WHERE id = $1`, [kbId])
    }
  })
})
