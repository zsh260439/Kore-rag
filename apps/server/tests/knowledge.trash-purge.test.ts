import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'
import {
  createIsolatedKnowledgeSchema,
  dropIsolatedKnowledgeSchema,
} from './knowledge.schema-fixture.js'

const pool = new Pool({ connectionString: DEFAULT_PG_URL, max: 2 })
let schema: string | null = null
let uploadRoot: string | null = null
let previousUploadRoot: string | undefined

const KB = '42000000-0000-4000-8000-000000000001'
const IV = '42000000-0000-4000-8000-000000000002'
const DOC_EXPIRED = '42000000-0000-4000-8000-000000000011'
const DOC_FRESH = '42000000-0000-4000-8000-000000000012'
const DOC_LIVE = '42000000-0000-4000-8000-000000000013'
const REV_EXPIRED = '42000000-0000-4000-8000-000000000021'
const REV_FRESH = '42000000-0000-4000-8000-000000000022'
const REV_LIVE = '42000000-0000-4000-8000-000000000023'
const CHUNK_EXPIRED = '42000000-0000-4000-8000-000000000031'
const CHUNK_FRESH = '42000000-0000-4000-8000-000000000032'
const CHUNK_LIVE = '42000000-0000-4000-8000-000000000033'
let expiredFile = ''

async function seedDocument(
  docId: string,
  revisionId: string,
  chunkId: string,
  name: string,
  deletedAgo: string | null,
  sourcePath: string | null
): Promise<void> {
  await pool.query(
    `INSERT INTO ${schema}.knowledge_documents
       (id, knowledge_base_id, name, ext, status, active_revision_id, deleted_at, source_path)
     VALUES ($1, $2, $3, 'md', 'indexed', $4, ${deletedAgo === null ? 'NULL' : `now() - interval '${deletedAgo}'`}, $5)`,
    [docId, KB, name, revisionId, sourcePath]
  )
  await pool.query(
    `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
     VALUES ($1, $2, 1)`,
    [revisionId, docId]
  )
  await pool.query(
    `INSERT INTO ${schema}.knowledge_chunks
       (id, document_id, revision_id, index_version_id, knowledge_base_id, content, char_count, sequence)
     VALUES ($1, $2, $3, $4, $5, 'x', 1, 0)`,
    [chunkId, docId, revisionId, IV, KB]
  )
  await pool.query(
    `INSERT INTO ${schema}.index_version_items (index_version_id, document_id, revision_id)
     VALUES ($1, $2, $3)`,
    [IV, docId, revisionId]
  )
}

beforeAll(async () => {
  try {
    await pool.query('SELECT 1')
  } catch {
    schema = null
    return
  }
  schema = await createIsolatedKnowledgeSchema(pool, 'kore_trash_purge')
  uploadRoot = mkdtempSync(join(tmpdir(), 'kore-trash-'))
  previousUploadRoot = process.env.KORE_UPLOAD_ROOT
  process.env.KORE_UPLOAD_ROOT = uploadRoot
  expiredFile = join(uploadRoot, 'expired.md')
  writeFileSync(expiredFile, 'old')

  await pool.query(
    `INSERT INTO ${schema}.knowledge_bases (id, name, status, current_index_version_id)
     VALUES ($1, 'trash-purge', 'active', $2)`,
    [KB, IV]
  )
  await pool.query(
    `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label) VALUES ($1, $2, 'v1')`,
    [IV, KB]
  )
  await seedDocument(DOC_EXPIRED, REV_EXPIRED, CHUNK_EXPIRED, '过期.md', '8 days', expiredFile)
  await seedDocument(DOC_FRESH, REV_FRESH, CHUNK_FRESH, '未到期.md', '1 day', null)
  await seedDocument(DOC_LIVE, REV_LIVE, CHUNK_LIVE, '正常.md', null, null)
})

afterAll(async () => {
  process.env.KORE_UPLOAD_ROOT = previousUploadRoot
  if (uploadRoot !== null) rmSync(uploadRoot, { recursive: true, force: true })
  if (schema !== null) await dropIsolatedKnowledgeSchema(pool, schema)
  await pool.end()
})

describe('KNOWLEDGE-TRASH 回收站到期清理', () => {
  it('数据库必须可用：回收站清理用例不得静默跳过', () => {
    expect(schema).not.toBeNull()
  })

  it('超过 7 天的软删文档连片段、修订、版本绑定与磁盘文件一起清除', async () => {
    if (schema === null) return
    const service = new KnowledgeService({ pool, schema })

    const result = await service.purgeExpiredTrash()

    expect(result).toEqual({ documents: 1, files: 1 })
    const docs = await pool.query(`SELECT id FROM ${schema}.knowledge_documents ORDER BY id`)
    expect(docs.rows.map((row) => row.id)).toEqual([DOC_FRESH, DOC_LIVE])
    const chunks = await pool.query(`SELECT id FROM ${schema}.knowledge_chunks ORDER BY id`)
    expect(chunks.rows.map((row) => row.id)).toEqual([CHUNK_FRESH, CHUNK_LIVE])
    const revisions = await pool.query(`SELECT id FROM ${schema}.knowledge_document_revisions ORDER BY id`)
    expect(revisions.rows.map((row) => row.id)).toEqual([REV_FRESH, REV_LIVE])
    const items = await pool.query(`SELECT document_id FROM ${schema}.index_version_items ORDER BY document_id`)
    expect(items.rows.map((row) => row.document_id)).toEqual([DOC_FRESH, DOC_LIVE])
    expect(existsSync(expiredFile)).toBe(false)
  })

  it('未到期与正常文档原样保留，重复清理不再产生删除', async () => {
    if (schema === null) return
    const service = new KnowledgeService({ pool, schema })

    const result = await service.purgeExpiredTrash()

    expect(result).toEqual({ documents: 0, files: 0 })
    const fresh = await pool.query(
      `SELECT deleted_at IS NOT NULL AS trashed, active_revision_id FROM ${schema}.knowledge_documents WHERE id = $1`,
      [DOC_FRESH]
    )
    expect(fresh.rows[0]).toMatchObject({ trashed: true, active_revision_id: REV_FRESH })
    const live = await pool.query(`SELECT deleted_at FROM ${schema}.knowledge_documents WHERE id = $1`, [DOC_LIVE])
    expect(live.rows[0].deleted_at).toBeNull()
  })
})
