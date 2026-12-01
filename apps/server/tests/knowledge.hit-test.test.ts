import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'
import type { Candidate, ChunkRow, RetrievalPort } from '../src/modules/retrieval/retrieval.types.js'
import {
  createIsolatedKnowledgeSchema,
  dropIsolatedKnowledgeSchema,
} from './knowledge.schema-fixture.js'

const pool = new Pool({ connectionString: DEFAULT_PG_URL, max: 2 })
let schema: string | null = null

const KB = '42000000-0000-4000-8000-000000000001'
const IV = '42000000-0000-4000-8000-000000000002'

beforeAll(async () => {
  try {
    await pool.query('SELECT 1')
  } catch {
    schema = null
    return
  }
  schema = await createIsolatedKnowledgeSchema(pool, 'kore_hit_test')
  await pool.query(
    `INSERT INTO ${schema}.knowledge_bases (id, name, status, current_index_version_id)
     VALUES ($1, 'hit-test', 'active', $2)`,
    [KB, IV]
  )
  await pool.query(
    `INSERT INTO ${schema}.index_versions (id, knowledge_base_id, label) VALUES ($1, $2, 'v1')`,
    [IV, KB]
  )
})

afterAll(async () => {
  if (schema !== null) await dropIsolatedKnowledgeSchema(pool, schema)
  await pool.end()
})

function candidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    chunkId: 'c-1',
    documentId: 'd-1',
    revisionId: 'r-1',
    indexVersionId: IV,
    knowledgeBaseId: KB,
    documentName: '磁共振安全筛查.pdf',
    ext: 'pdf',
    page: 1,
    section: '六、磁共振安全筛查',
    content: '进入磁共振检查室前须完成金属筛查问卷。',
    documentRole: null,
    tags: [],
    bm25Score: 79.28,
    vectorScore: 0.702,
    rrfScore: 0.0344,
    matchedBy: ['bm25', 'vector'],
    ceScore: null,
    evidenceScore: 87.5,
    kept: true,
    drop: null,
    ...overrides,
  }
}

describe('KNOWLEDGE-HIT-TEST 命中测试接线', () => {
  it('数据库必须可用：命中测试接线用例不得静默跳过', () => {
    expect(schema).not.toBeNull()
  })

  it('注入完整管线后映射四路分数、kept/drop 与漏斗', async () => {
    if (schema === null) return
    const calls: unknown[] = []
    const service = new KnowledgeService({
      pool,
      schema,
      hitTest: {
        hitTest: async (options) => {
          calls.push(options)
          return {
            query: options.query,
            candidates: [
              candidate(),
              candidate({
                chunkId: 'c-2',
                bm25Score: null,
                vectorScore: 0.55,
                rrfScore: 0.016,
                matchedBy: ['vector'],
                kept: false,
                drop: 'budget',
              }),
            ],
            candidateCount: 120,
            recalled: 97,
            kept: 1,
            drops: { low_score: 0, duplicate: 23, budget: 87 },
            ms: 1900,
          }
        },
      },
    })

    const result = await service.search(KB, '磁共振检查前需要做哪些安全筛查', 10, false)

    expect(calls[0]).toMatchObject({
      query: '磁共振检查前需要做哪些安全筛查',
      kbIds: [KB],
      indexVersions: [IV],
      topK: 10,
      rewrite: false,
      config: { queryAnalysisEnabled: false },
    })
    expect(result.hits[0]).toMatchObject({
      chunkId: 'c-1',
      score: 87.5,
      bm25Score: 79.28,
      sectionPath: '六、磁共振安全筛查',
      kept: true,
      dropReason: null,
      scoreDetail: { bm25: 79.28, vector: 0.702, rrf: 0.0344, ce: null },
    })
    expect(result.hits[1]).toMatchObject({ bm25Score: 0, kept: false, dropReason: 'budget' })
    expect(result.debug).toEqual({
      candidateCount: 120,
      recalled: 97,
      kept: 1,
      drops: { low_score: 0, duplicate: 23, budget: 87 },
      ms: 1900,
    })
  })

  it('未注入完整管线时仍走关键词兜底，debug 为 null', async () => {
    if (schema === null) return
    const row: ChunkRow = {
      chunkId: 'c-9',
      documentId: 'd-9',
      revisionId: 'r-9',
      indexVersionId: IV,
      knowledgeBaseId: KB,
      documentName: '兜底.md',
      ext: 'md',
      page: null,
      section: '兜底',
      content: '关键词通道',
      documentRole: null,
      tags: [],
      bm25Score: 3.2,
      vectorDistance: null,
      deletedAt: null,
    }
    const retrieval: RetrievalPort = { bm25: async () => [row], vector: async () => [] }

    const result = await new KnowledgeService({ pool, schema, retrieval }).search(KB, '兜底', 5)

    expect(result.hits).toHaveLength(1)
    expect(result.hits[0].bm25Score).toBe(3.2)
    expect(result.debug).toBeNull()
  })
})
