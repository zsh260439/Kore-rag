import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'
import { createIndexBuilder } from '../src/modules/retrieval/pg/index-builder.js'
import type { EmbeddingPort } from '../src/modules/llm/embedding/embedding.port.js'
import {
  createIsolatedKnowledgeSchema,
  dropIsolatedKnowledgeSchema,
} from './knowledge.schema-fixture.js'

const pool = new Pool({ connectionString: DEFAULT_PG_URL, max: 2 })
let schema: string | null = null

const KB = '20000000-0000-4000-8000-000000000001'
const IV = '20000000-0000-4000-8000-000000000002'
const uploadRoot = mkdtempSync(join(tmpdir(), 'kore-upload-'))

beforeAll(async () => {
  process.env.KORE_UPLOAD_ROOT = uploadRoot
  try {
    await pool.query('SELECT 1')
  } catch {
    schema = null
    return
  }
  schema = await createIsolatedKnowledgeSchema(pool, 'kore_doc_status')
  await pool.query(
    `INSERT INTO ${schema}.knowledge_bases (id, name, status, current_index_version_id, created_at)
     VALUES ($1, 'status-kb', 'active', $2, '2026-11-01T00:00:00Z')`,
    [KB, IV]
  )
  await pool.query(
    `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label, created_at)
     VALUES ($1, $2, 'v1', '2026-11-01T00:00:00Z')`,
    [IV, KB]
  )
})

afterAll(async () => {
  if (schema !== null) await dropIsolatedKnowledgeSchema(pool, schema)
  await pool.end()
  delete process.env.KORE_UPLOAD_ROOT
  rmSync(uploadRoot, { recursive: true, force: true })
})

const service = () => new KnowledgeService({ pool, schema: schema as string })

/** 造一个「status 写了 indexed，但当前 manifest 下没有任何块」的文档。 */
async function insertDocWithStatus(
  id: string,
  name: string,
  status: string,
  chunks: number
): Promise<void> {
  const revisionId = randomUUID()
  await pool.query(
    `INSERT INTO ${schema}.knowledge_documents
       (id, knowledge_base_id, name, ext, status, active_revision_id, created_at)
     VALUES ($1, $2, $3, 'md', $4, $5, '2026-11-01T00:00:00Z')`,
    [id, KB, name, status, chunks > 0 ? revisionId : null]
  )
  if (chunks === 0) return
  await pool.query(
    `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
     VALUES ($1, $2, $3)`,
    [revisionId, id, chunks]
  )
  for (let index = 0; index < chunks; index += 1) {
    await pool.query(
      `INSERT INTO ${schema}.knowledge_chunks
         (id, document_id, revision_id, index_version_id, knowledge_base_id, content, char_count, sequence)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, 'x', 1, $5)`,
      [id, revisionId, IV, KB, index]
    )
  }
}

describe('KNOWLEDGE-DOC-STATUS 状态与块数必须自洽', () => {
  it('status 写着 indexed 但当前 manifest 下 0 块时，列表不报「已索引」', async () => {
    if (schema === null) return
    await insertDocWithStatus('30000000-0000-4000-8000-000000000001', '假已索引.md', 'indexed', 0)

    const [doc] = await service().listDocuments(KB)

    expect(doc.chunkCount).toBe(0)
    // 「已索引」必须有块背书；0 块只能算待处理，否则状态与块数自相矛盾
    expect(doc.status).toBe('processing')
  })

  it('有块且 status=indexed 的文档仍报已索引', async () => {
    if (schema === null) return
    await insertDocWithStatus('30000000-0000-4000-8000-000000000002', '真已索引.md', 'indexed', 2)

    const docs = await service().listDocuments(KB)
    const doc = docs.find((item) => item.name === '真已索引.md')

    expect(doc?.chunkCount).toBe(2)
    expect(doc?.status).toBe('indexed')
  })

  it('统计桶之和等于文档总数，0 块文档计入处理中', async () => {
    if (schema === null) return
    await insertDocWithStatus('30000000-0000-4000-8000-000000000003', '失败.md', 'failed', 0)

    const stats = await service().knowledgeBaseStats(KB)
    const { indexed, processing, failed } = stats.documents

    expect(indexed + processing + failed).toBe(stats.documentCount)
    expect(indexed).toBe(1)
    expect(failed).toBe(1)
  })

  it('上传落真实字节与 size_bytes，并按解析结果写出可检索片段', async () => {
    if (schema === null) return
    const body = '# 新登记\n\n温度控制在 2 到 8 摄氏度，异常件需要复检。'
    const created = await service().uploadDocument(KB, '新登记.md', Buffer.from(body, 'utf8'))

    expect(created.indexResult.status).toBe('indexed')
    expect(created.document.status).toBe('indexed')
    expect(created.document.chunkCount).toBe(created.indexResult.chunks)
    expect(created.document.chunkCount).toBeGreaterThan(0)
    // 没有注入 embedding 端口时不编造向量，但要如实说明原因
    expect(created.embeddedChunks).toBe(0)
    expect(created.embeddingError).toBe('向量通道未接入')

    const row = await pool.query(
      `SELECT size_bytes, status, source_path FROM ${schema}.knowledge_documents WHERE id = $1`,
      [created.document.id]
    )
    expect(Number(row.rows[0].size_bytes)).toBe(Buffer.byteLength(body))
    expect(row.rows[0].status).toBe('indexed')
    // 原文件必须真落盘，详情页与下载都依赖这条路径
    expect(statSync(String(row.rows[0].source_path)).size).toBe(Buffer.byteLength(body))
  })

  it('注入 embedding 端口后，上传的每个片段都写入真实向量', async () => {
    if (schema === null) return
    const vector = new Array(1024).fill(0.01)
    const port: EmbeddingPort = {
      available: true,
      fingerprint: 'fake:1024',
      model: 'fake-embedding',
      dimensions: 1024,
      async embed() {
        return vector
      },
      async embedMany(texts: string[]) {
        return texts.map(() => vector)
      }
    }
    const svc = new KnowledgeService({
      pool,
      schema,
      embeddings: createIndexBuilder({ pool, schema, port })
    })

    const created = await svc.uploadDocument(
      KB,
      '向量补全.md',
      Buffer.from('# 向量补全\n\n这条文档需要真的生成向量。', 'utf8')
    )

    expect(created.indexResult.status).toBe('indexed')
    expect(created.embeddedChunks).toBe(created.indexResult.chunks)
    expect(created.embeddingError).toBeNull()
    const row = await pool.query(
      `SELECT count(*)::int AS n FROM ${schema}.knowledge_chunks
        WHERE document_id = $1 AND embedding IS NOT NULL`,
      [created.document.id]
    )
    expect(Number(row.rows[0].n)).toBe(created.indexResult.chunks)
  })

  it('切块参数来自当前生效设置：调小上限后重建，块数变多且版本 manifest 跟着更新', async () => {
    if (schema === null) return
    // 12 个短段落：默认 1400/1800 会合并成 1 块，上限压到 220 后必须切成多块
    const body = Array.from(
      { length: 12 },
      (_, index) => `## 第 ${index + 1} 节\n\n${'段落正文用于验证切块边界。'.repeat(8)}`
    ).join('\n\n')
    const uploaded = await service().uploadDocument(KB, '切块参数.md', Buffer.from(body, 'utf8'))
    expect(uploaded.indexResult.status).toBe('indexed')
    const chunksBefore = uploaded.indexResult.chunks

    const values = {
      'chunk.targetChars': 200,
      'chunk.maxChars': 220,
      'chunk.minChars': 50,
      'chunk.overlapChars': 0
    }
    const builder = {
      buildIndex: vi.fn(async () => ({
        indexVersionId: IV,
        label: 'v1',
        documentCount: 1,
        chunkCount: 1,
        status: 'ready' as const,
        failedDocuments: []
      }))
    }
    const svc = new KnowledgeService({
      pool,
      schema,
      builder,
      settings: { readState: async () => ({ values }) }
    })
    // 只有整库重建才代表这一版的实际切块参数，因此这里走整库
    await svc.buildIndex(KB, [])

    const after = (await svc.listDocuments(KB)).find((doc) => doc.id === uploaded.document.id)
    expect(after?.chunkCount).toBeGreaterThan(chunksBefore)

    // 版本行记录的是这一版真实用过的切块参数，不能还显示 1400
    const manifest = await pool.query(
      `SELECT chunk_size, chunk_overlap FROM ${schema}.index_versions WHERE id = $1`,
      [IV]
    )
    expect(Number(manifest.rows[0].chunk_size)).toBe(200)
    expect(Number(manifest.rows[0].chunk_overlap)).toBe(0)
  })

  it('重建中的待切分与处理中优先于旧片段，不会被派生回已索引', async () => {
    if (schema === null) return
    await insertDocWithStatus('30000000-0000-4000-8000-000000000010', '待切分.md', 'pending', 1)
    await insertDocWithStatus('30000000-0000-4000-8000-000000000011', '处理中.md', 'processing', 1)

    const docs = await service().listDocuments(KB)
    expect(docs.find((doc) => doc.name === '待切分.md')?.status).toBe('pending')
    expect(docs.find((doc) => doc.name === '处理中.md')?.status).toBe('processing')
  })
})
