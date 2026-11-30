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

const KB = '40000000-0000-4000-8000-000000000001'
const IV = '40000000-0000-4000-8000-000000000002'
const OLD_IV = '40000000-0000-4000-8000-000000000003'

beforeAll(async () => {
  try {
    await pool.query('SELECT 1')
  } catch {
    schema = null
    return
  }
  schema = await createIsolatedKnowledgeSchema(pool, 'kore_doc_stats')
  await pool.query(
    `INSERT INTO ${schema}.knowledge_bases (id, name, status, current_index_version_id, created_at)
     VALUES ($1, 'stats-kb', 'active', $2, '2026-11-01T00:00:00Z')`,
    [KB, IV]
  )
  await pool.query(
    `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label, created_at)
     VALUES ($1, $2, 'v2', '2026-11-02T00:00:00Z'), ($3, $2, 'v1', '2026-11-01T00:00:00Z')`,
    [IV, KB, OLD_IV]
  )
})

afterAll(async () => {
  if (schema !== null) await dropIsolatedKnowledgeSchema(pool, schema)
  await pool.end()
})

const service = () => new KnowledgeService({ pool, schema: schema as string })

interface ChunkSpec {
  revision: 'active' | 'old'
  indexVersion: 'current' | 'old'
  chars: number
  sourceKind: string | null
}

/** 造文档：可分别控制 chunk 落在哪个 revision / 哪个索引版本。 */
async function insertDoc(
  id: string,
  name: string,
  chunks: ChunkSpec[],
  activeRevision: 'active' | 'old' | null
): Promise<void> {
  const activeRevId = id.replace(/^50000000/, '60000000')
  const oldRevId = id.replace(/^50000000/, '70000000')
  await pool.query(
    `INSERT INTO ${schema}.knowledge_documents
       (id, knowledge_base_id, name, ext, status, active_revision_id, created_at)
     VALUES ($1, $2, $3, 'md', 'indexed', $4, '2026-11-01T00:00:00Z')`,
    [id, KB, name, activeRevision === null ? null : activeRevision === 'active' ? activeRevId : oldRevId]
  )
  await pool.query(
    `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, chunk_count)
     VALUES ($1, $2, 0), ($3, $2, 0)`,
    [activeRevId, id, oldRevId]
  )
  for (const [index, chunk] of chunks.entries()) {
    await pool.query(
      `INSERT INTO ${schema}.knowledge_chunks
         (id, document_id, revision_id, index_version_id, knowledge_base_id,
          content, char_count, source_kind, sequence)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, 'x', $5, $6, $7)`,
      [
        id,
        chunk.revision === 'active' ? activeRevId : oldRevId,
        chunk.indexVersion === 'current' ? IV : OLD_IV,
        KB,
        chunk.chars,
        chunk.sourceKind,
        index
      ]
    )
  }
}

describe('KNOWLEDGE-DOC-STATS 列表的字数与来源', () => {
  it('字数取当前 manifest × active revision 的 char_count 合计', async () => {
    if (schema === null) return
    await insertDoc(
      '50000000-0000-4000-8000-000000000001',
      '字数口径.md',
      [
        { revision: 'active', indexVersion: 'current', chars: 120, sourceKind: 'text' },
        { revision: 'active', indexVersion: 'current', chars: 80, sourceKind: 'text' },
      ],
      'active'
    )

    const doc = (await service().listDocuments(KB)).find((item) => item.name === '字数口径.md')

    expect(doc?.chunkCount).toBe(2)
    expect(doc?.charCount).toBe(200)
    expect(doc?.sourceKind).toBe('text')
  })

  it('旧 revision / 旧索引版本的片段不计入字数与来源', async () => {
    if (schema === null) return
    await insertDoc(
      '50000000-0000-4000-8000-000000000002',
      '旧版不混入.md',
      [
        { revision: 'active', indexVersion: 'current', chars: 50, sourceKind: 'pdf-ocr' },
        // 同一文档的旧 revision：重建后残留，不能算进当前口径
        { revision: 'old', indexVersion: 'current', chars: 999, sourceKind: 'text' },
        // 旧索引版本：回滚后仍留在库里，也不能算
        { revision: 'active', indexVersion: 'old', chars: 888, sourceKind: 'eval' },
      ],
      'active'
    )

    const doc = (await service().listDocuments(KB)).find((item) => item.name === '旧版不混入.md')

    // 变异点：把 sum 改成跨 revision 汇总会得到 1937，用例必须变红
    expect(doc?.chunkCount).toBe(1)
    expect(doc?.charCount).toBe(50)
    expect(doc?.sourceKind).toBe('pdf-ocr')
  })

  it('没有片段的文档不出假字数：charCount 为 null、来源为 null', async () => {
    if (schema === null) return
    await insertDoc('50000000-0000-4000-8000-000000000003', '空文档.md', [], null)

    const doc = (await service().listDocuments(KB)).find((item) => item.name === '空文档.md')

    // 0 片段不等于「0 字」；没有内容就该是未知，由 UI 显示「—」
    expect(doc?.chunkCount).toBe(0)
    expect(doc?.charCount).toBeNull()
    expect(doc?.sourceKind).toBeNull()
  })

  it('同一文档混多种来源时不挑一个冒充，返回 null', async () => {
    if (schema === null) return
    await insertDoc(
      '50000000-0000-4000-8000-000000000004',
      '混合来源.md',
      [
        { revision: 'active', indexVersion: 'current', chars: 10, sourceKind: 'text' },
        { revision: 'active', indexVersion: 'current', chars: 10, sourceKind: 'pdf-ocr' },
      ],
      'active'
    )

    const doc = (await service().listDocuments(KB)).find((item) => item.name === '混合来源.md')

    expect(doc?.charCount).toBe(20)
    expect(doc?.sourceKind).toBeNull()
  })
})
