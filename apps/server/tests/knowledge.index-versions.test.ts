import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import type { KnowledgeIndexBuilder } from '../src/modules/retrieval/pg/index-builder.js'
import { createAIndexBuilder } from '../src/modules/knowledge/a-index-builder.js'
import { KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'
import {
  createIsolatedKnowledgeSchema,
  dropIsolatedKnowledgeSchema
} from './knowledge.schema-fixture.js'

const pool = new Pool({ connectionString: DEFAULT_PG_URL, max: 2 })
let schema: string | null = null
const uploadRoot = mkdtempSync(join(tmpdir(), 'kore-iv-'))

beforeAll(async () => {
  process.env.KORE_UPLOAD_ROOT = uploadRoot
  try {
    await pool.query('SELECT 1')
  } catch {
    schema = null
    return
  }
  schema = await createIsolatedKnowledgeSchema(pool, 'kore_iv_create')
})

afterAll(async () => {
  if (schema !== null) await dropIsolatedKnowledgeSchema(pool, schema)
  await pool.end()
  delete process.env.KORE_UPLOAD_ROOT
  rmSync(uploadRoot, { recursive: true, force: true })
})

/** 只回放计数，不真的调模型：这一组用例验证的是版本编排，不是 embedding 精度。 */
function stubEmbeddingBuilder(): KnowledgeIndexBuilder {
  return {
    buildKnowledgeIndex: vi.fn(async (options: { documentIds?: string[] }) => ({
      kbId: 'kb',
      indexVersionId: 'iv',
      provider: 'stub',
      fingerprint: 'stub:1024',
      dimensions: 1024,
      total: options.documentIds === undefined ? 0 : 1,
      embedded: options.documentIds === undefined ? 0 : 1,
      skipped: 0,
      batches: 0,
      dimensionRecreated: false
    }))
  } as unknown as KnowledgeIndexBuilder
}

describe('KNOWLEDGE-IV-CREATE 新建索引版本', () => {
  it('新建版本会写新行、整库重切、切指针，旧版本片段仍可回滚', async () => {
    if (schema === null) return
    const kbId = randomUUID()
    const docId = randomUUID()
    const v1 = randomUUID()
    const rev1 = randomUUID()
    const file = join(uploadRoot, '重启源.md')
    writeFileSync(file, '# 重启源\n\n一小时后需要重新切片的内容。\n\n## 第二节\n\n再来一段。', 'utf8')

    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status, current_index_version_id)
       VALUES ($1, '版本库', 'active', $2)`,
      [kbId, v1]
    )
    await pool.query(
      `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label, chunk_size)
       VALUES ($1, $2, 'v1', 1400)`,
      [v1, kbId]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents
         (id, knowledge_base_id, name, ext, status, active_revision_id, source_path)
       VALUES ($1, $2, '重启源.md', 'md', 'indexed', $3, $4)`,
      [docId, kbId, rev1, file]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
       VALUES ($1, $2, 1)`,
      [rev1, docId]
    )
    await pool.query(
      `INSERT INTO ${schema}.index_version_items (index_version_id, document_id, revision_id)
       VALUES ($1, $2, $3)`,
      [v1, docId, rev1]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_chunks
         (id, document_id, revision_id, index_version_id, knowledge_base_id, content, sequence, char_count)
       VALUES ($1, $2, $3, $4, $5, 'v1 的旧片段', 0, 6)`,
      [randomUUID(), docId, rev1, v1, kbId]
    )

    const service = new KnowledgeService({
      pool,
      schema,
      builder: createAIndexBuilder({
        pool,
        schema,
        indexBuilder: stubEmbeddingBuilder()
      })
    })

    const result = await service.buildIndex(kbId, [], 'v2')
    expect(result.label).toBe('v2')
    expect(result.status).toBe('ready')

    const versions = await pool.query(
      `SELECT id, label, chunk_size FROM ${schema}.index_versions
        WHERE knowledge_base_id = $1 ORDER BY created_at, id`,
      [kbId]
    )
    expect(versions.rows).toHaveLength(2)
    expect(versions.rows.map((row) => row.label)).toEqual(['v1', 'v2'])
    // 新版本 manifest 记录本次真实参数（默认 1400），不是空值
    expect(Number(versions.rows[1].chunk_size)).toBe(1400)

    const pointer = await pool.query(
      `SELECT current_index_version_id AS id FROM ${schema}.knowledge_bases WHERE id = $1`,
      [kbId]
    )
    expect(pointer.rows[0].id).toBe(result.indexVersionId)

    // 旧版本片段必须还在：回滚依赖它
    const oldChunks = await pool.query(
      `SELECT count(*)::int AS n FROM ${schema}.knowledge_chunks
        WHERE document_id = $1 AND index_version_id = $2`,
      [docId, v1]
    )
    expect(Number(oldChunks.rows[0].n)).toBe(1)

    const newChunks = await pool.query(
      `SELECT count(*)::int AS n FROM ${schema}.knowledge_chunks
        WHERE document_id = $1 AND index_version_id = $2`,
      [docId, result.indexVersionId]
    )
    expect(Number(newChunks.rows[0].n)).toBeGreaterThan(0)

    const afterBuild = (await service.listDocuments(kbId))[0]
    expect(afterBuild.chunkCount).toBe(Number(newChunks.rows[0].n))

    // 切回 v1：active revision 与块数都要跟着回到旧版本
    await service.setCurrentIndexVersion(kbId, v1)
    const back = (await service.listDocuments(kbId))[0]
    expect(back.chunkCount).toBe(1)
    const revision = await pool.query(
      `SELECT active_revision_id FROM ${schema}.knowledge_documents WHERE id = $1`,
      [docId]
    )
    expect(revision.rows[0].active_revision_id).toBe(rev1)
  })

  it('解析失败的文档沿用旧版本片段，新版本不会静默少文档', async () => {
    if (schema === null) return
    const kbId = randomUUID()
    const okDocId = randomUUID()
    const brokenDocId = randomUUID()
    const v1 = randomUUID()
    const okRev = randomUUID()
    const brokenRev = randomUUID()
    const okFile = join(uploadRoot, '正常.md')
    writeFileSync(okFile, '# 正常\n\n这一段可以正常解析。', 'utf8')

    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status, current_index_version_id)
       VALUES ($1, '缺文件库', 'active', $2)`,
      [kbId, v1]
    )
    await pool.query(
      `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label) VALUES ($1, $2, 'v1')`,
      [v1, kbId]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents
         (id, knowledge_base_id, name, ext, status, active_revision_id, source_path)
       VALUES ($1, $3, '正常.md', 'md', 'indexed', $4, $5),
              ($2, $3, '缺文件.md', 'md', 'indexed', $6, $7)`,
      [
        okDocId,
        brokenDocId,
        kbId,
        okRev,
        okFile,
        brokenRev,
        join(uploadRoot, 'missing-on-purpose.md')
      ]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
       VALUES ($1, $3, 1), ($2, $4, 2)`,
      [okRev, brokenRev, okDocId, brokenDocId]
    )
    await pool.query(
      `INSERT INTO ${schema}.index_version_items (index_version_id, document_id, revision_id)
       VALUES ($1, $2, $4), ($1, $3, $5)`,
      [v1, okDocId, brokenDocId, okRev, brokenRev]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_chunks
         (id, document_id, revision_id, index_version_id, knowledge_base_id, content, sequence, char_count)
       VALUES (gen_random_uuid(), $1, $3, $5, $6, '旧版本片段一', 0, 6),
              (gen_random_uuid(), $1, $3, $5, $6, '旧版本片段二', 1, 6),
              (gen_random_uuid(), $2, $4, $5, $6, '正常文档旧片段', 0, 7)`,
      [brokenDocId, okDocId, brokenRev, okRev, v1, kbId]
    )

    const service = new KnowledgeService({
      pool,
      schema,
      builder: createAIndexBuilder({ pool, schema, indexBuilder: stubEmbeddingBuilder() })
    })
    const result = await service.buildIndex(kbId, [], 'v2')
    // 有一篇解析不了：版本照建（partial），并如实报出是哪一篇、试了几次
    expect(result.status).toBe('partial')
    expect(result.failedDocuments).toHaveLength(1)
    expect(result.failedDocuments[0]).toMatchObject({
      documentId: brokenDocId,
      name: '缺文件.md',
      attempts: 3
    })

    const carried = await pool.query(
      `SELECT count(*)::int AS n FROM ${schema}.knowledge_chunks
        WHERE document_id = $1 AND index_version_id = $2`,
      [brokenDocId, result.indexVersionId]
    )
    expect(Number(carried.rows[0].n)).toBe(2)
    const items = await pool.query(
      `SELECT revision_id FROM ${schema}.index_version_items
        WHERE index_version_id = $1 AND document_id = $2`,
      [result.indexVersionId, brokenDocId]
    )
    expect(items.rows[0]?.revision_id).toBe(brokenRev)

    // 新版本对两篇文档都完整
    const docs = await service.listDocuments(kbId)
    const broken = docs.find((doc) => doc.id === brokenDocId)
    expect(broken?.chunkCount).toBe(2)
  })

  it('重建期间文档先显示处理中，完成后回到已索引', async () => {
    if (schema === null) return
    const kbId = randomUUID()
    const docId = randomUUID()
    const v1 = randomUUID()
    const rev1 = randomUUID()
    const file = join(uploadRoot, '状态源.md')
    writeFileSync(file, '# 状态源\n\n重建期间应该显示处理中。', 'utf8')

    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status, current_index_version_id)
       VALUES ($1, '状态库', 'active', $2)`,
      [kbId, v1]
    )
    await pool.query(
      `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label) VALUES ($1, $2, 'v1')`,
      [v1, kbId]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents
         (id, knowledge_base_id, name, ext, status, active_revision_id, source_path)
       VALUES ($1, $2, '状态源.md', 'md', 'indexed', $3, $4)`,
      [docId, kbId, rev1, file]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
       VALUES ($1, $2, 1)`,
      [rev1, docId]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_chunks
         (id, document_id, revision_id, index_version_id, knowledge_base_id, content, sequence, char_count)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, '旧片段', 0, 3)`,
      [docId, rev1, v1, kbId]
    )

    let release: () => void = () => {}
    const gate = new Promise<void>((done) => {
      release = done
    })
    const gatedBuilder = {
      buildKnowledgeIndex: vi.fn(async () => {
        await gate
        return {
          kbId,
          indexVersionId: v1,
          provider: 'stub',
          fingerprint: 'stub:1024',
          dimensions: 1024,
          total: 0,
          embedded: 0,
          skipped: 0,
          batches: 0,
          dimensionRecreated: false
        }
      })
    } as unknown as KnowledgeIndexBuilder
    const service = new KnowledgeService({
      pool,
      schema,
      builder: createAIndexBuilder({ pool, schema, indexBuilder: gatedBuilder })
    })

    const building = service.buildIndex(kbId, [], 'v2')
    await vi.waitFor(async () => {
      const row = await pool.query(
        `SELECT status FROM ${schema}.knowledge_documents WHERE id = $1`,
        [docId]
      )
      expect(row.rows[0].status).toBe('processing')
    })
    // 重建进行中从列表看到的是「处理中」，不是旧的「已索引」
    expect((await service.listDocuments(kbId))[0].status).toBe('processing')

    release()
    await building

    expect((await service.listDocuments(kbId))[0].status).toBe('indexed')
  })
})
