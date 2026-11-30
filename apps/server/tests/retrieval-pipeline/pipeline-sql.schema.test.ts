/**
 * 负责：在真实 PG 上执行迁移来的检索 SQL，证明它们能跑在本项目 `kore` 的蛇形 schema 上。
 * 不负责：检索排序/融合/门禁语义（见其他 pipeline 用例）。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 为什么必须存在：迁移自基准的 SQL 原样使用 TypeORM 驼峰表名/列名（`knowledge_document`、
 * `chunk."revisionId"`），在本项目 schema 上会直接 `column does not exist`。只锁 SQL 文本
 * 的用例挡不住这种「文本正确但跑不通」的回归，这里用真实库执行兜底。
 */

import assert from 'node:assert/strict'
import { afterAll, beforeAll, describe, it } from 'vitest'
import { Pool } from 'pg'
import type { DataSource } from 'typeorm'

import { DEFAULT_PG_URL } from '../../src/modules/retrieval/pg/kore-constants.js'
import { KnowledgeBm25Service } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-bm25.service.js'
import { KnowledgeVectorStoreService } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-vector-store.service.js'
import { RetrievalContextStage } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.context.stage.js'
import { RetrievalReferenceRecallStage } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.reference-recall.stage.js'
import type { KnowledgeQueryPlan } from '../../src/modules/retrieval/pipeline/query-understanding/knowledge-query-plan.types.js'
import {
  createIsolatedKnowledgeSchema,
  dropIsolatedKnowledgeSchema
} from '../knowledge.schema-fixture.js'

const KB_ID = '11111111-1111-4111-8111-111111111111'
const DOC_ID = '22222222-2222-4222-8222-222222222222'
const REVISION_ID = '33333333-3333-4333-8333-333333333333'
const INDEX_VERSION_ID = '44444444-4444-4444-8444-444444444444'
const CHUNK_ID = '55555555-5555-4555-8555-555555555555'

/** 被测服务依赖 TypeORM 的 `DataSource.query(sql, params) → rows[]`；pg.Pool 返回 { rows }。 */
function asDataSource(pool: Pool): DataSource {
  return {
    query: async (sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows
  } as unknown as DataSource
}

function referencePlan(): KnowledgeQueryPlan {
  return {
    originalQuery: '生鲜冷链配送温控标准',
    normalizedQuery: '生鲜冷链配送温控标准',
    bm25Query: '生鲜冷链 温控标准',
    vectorQuery: '生鲜冷链配送温控标准',
    rewriteApplied: false,
    analysis: null,
    ruleSignal: {
      suggestedRetrievalMode: 'hybrid',
      confidence: 'low',
      reasons: [],
      exactTerms: [],
      shortQuery: false,
      procedureLike: false
    },
    entities: [],
    constraints: [],
    scopeTerms: [],
    excludedTerms: [],
    retrievalHintTerms: [],
    droppedRetrievalHintTerms: [],
    retrievalHintConflict: false,
    scope: {
      mode: 'explicit_single',
      objects: [{ value: 'S04-生鲜冷链配送温控标准.pdf', kind: 'filename', source: 'explicit' }]
    },
    executionProfile: {
      userIntent: 'fact_lookup',
      task: 'fact_lookup',
      scopeMode: 'explicit_single',
      retrievalMode: 'hybrid',
      answerMode: 'rag'
    },
    evidencePlan: {
      identifiers: [],
      numericTerms: [],
      fieldSlots: [],
      evidenceTerms: ['温控'],
      evidenceIncomplete: false,
      referenceTerms: ['温控'],
      complexity: 'single_fact',
      needsReference: true,
      targetTopK: 4,
      maxTopK: 8,
      requiredCoverage: 0.9
    },
    retrieval: {
      mode: 'hybrid',
      bm25Weight: 1,
      vectorWeight: 1,
      candidateMultiplier: 4,
      minCandidateLimit: 20,
      maxCandidateLimit: 80
    },
    fallbackRetrieval: null
  }
}

describe('迁移检索 SQL 必须能在 kore 蛇形 schema 上执行', () => {
  const connectionString = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
  /** 建表用独立池；被测服务用带 search_path 的池，避免 SET 只作用于单条连接。 */
  const adminPool = new Pool({ connectionString, max: 2 })
  let pool = adminPool
  let schema: string | null = null
  let dbAvailable = false

  beforeAll(async () => {
    try {
      await adminPool.query('select 1')
      dbAvailable = true
    } catch {
      return
    }
    schema = await createIsolatedKnowledgeSchema(adminPool, 'kore_pipeline_sql')
    pool = new Pool({
      connectionString,
      max: 2,
      options: `-c search_path=${schema},public`
    })
    await pool.query(
      `INSERT INTO ${schema}.knowledge_bases (id, name, status, current_index_version_id)
       VALUES ($1, 'pipeline-sql-kb', 'active', $2)`,
      [KB_ID, INDEX_VERSION_ID]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_document_revisions (id, document_id, source_hash, chunk_count)
       VALUES ($1, $2, 'hash', 1)`,
      [REVISION_ID, DOC_ID]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_documents
         (id, knowledge_base_id, name, ext, status, active_revision_id)
       VALUES ($1, $2, 'S04-生鲜冷链配送温控标准.pdf', 'pdf', 'indexed', $3)`,
      [DOC_ID, KB_ID, REVISION_ID]
    )
    await pool.query(
      `INSERT INTO ${schema}.knowledge_chunks
         (id, document_id, revision_id, index_version_id, knowledge_base_id,
          document_name, ext, page, primary_title, section_path, content, sequence, embedding)
       VALUES ($1, $2, $3, $4, $5,
               'S04-生鲜冷链配送温控标准.pdf', 'pdf', 1, NULL, '第 1 页',
               '生鲜冷链配送温控作业标准：叶菜类车厢温度保持 2 至 6 摄氏度。', 0,
               $6::vector)`,
      [
        CHUNK_ID,
        DOC_ID,
        REVISION_ID,
        INDEX_VERSION_ID,
        KB_ID,
        `[${Array.from({ length: 1024 }, (_, index) => (index === 0 ? 1 : 0)).join(',')}]`
      ]
    )
    // pg_search 的 bm25 索引按 schema 隔离，必须与被测表建在同一 schema。
    await pool.query(`
      CREATE INDEX knowledge_chunks_bm25_idx ON ${schema}.knowledge_chunks
        USING bm25 (id, knowledge_base_id, document_id, document_name, content, section_path)
        WITH (key_field = 'id', search_tokenizer = 'chinese_compatible')
    `)
  })

  afterAll(async () => {
    if (pool !== adminPool) await pool.end()
    if (schema !== null) await dropIsolatedKnowledgeSchema(adminPool, schema)
    await adminPool.end()
  })

  it('数据库必须可用：SQL 兼容性断言不得静默跳过', () => {
    assert.equal(dbAvailable, true)
  })

  it('BM25 SQL 能在隔离 schema 上返回命中', async () => {
    if (schema === null) return
    const service = new KnowledgeBm25Service(asDataSource(pool))

    const hits = await service.search('冷链 温控', KB_ID, 10)

    assert.equal(hits.length, 1)
    assert.equal(hits[0].chunkId, CHUNK_ID)
    assert.equal(hits[0].documentName, 'S04-生鲜冷链配送温控标准.pdf')
    assert.equal(hits[0].sectionPath, '第 1 页')
  })

  it('向量 SQL 能在隔离 schema 上返回命中并回填 metadata', async () => {
    if (schema === null) return
    const embedding = {
      embedQuery: async () =>
        Array.from({ length: 1024 }, (_, index) => (index === 0 ? 1 : 0)),
      getAccumulatedEmbedMs: () => 0,
      getQueryEmbedStats: () => ({ embeds: 0, cacheHits: 0 })
    }
    const service = new KnowledgeVectorStoreService(embedding as never, asDataSource(pool))

    const results = await service.similaritySearchWithScore('冷链 温控', 5, KB_ID)

    assert.equal(results.length, 1)
    assert.equal(results[0][0].id, CHUNK_ID)
    assert.equal(results[0][0].metadata.documentName, 'S04-生鲜冷链配送温控标准.pdf')
    assert.equal(results[0][0].metadata.sequence, 0)
  })

  it('参考召回 SQL 能在隔离 schema 上返回候选', async () => {
    if (schema === null) return
    const stage = new RetrievalReferenceRecallStage(asDataSource(pool))

    const candidates = await stage.recall({
      knowledgeBaseId: KB_ID,
      plan: referencePlan(),
      limit: 10
    })

    assert.equal(candidates.length > 0, true)
    assert.equal(candidates[0].chunkId, CHUNK_ID)
  })

  it('软删文档不再被 BM25 / 向量 / 参考召回 / 兄弟片段召回', async () => {
    if (schema === null) return
    await pool.query(
      `UPDATE ${schema}.knowledge_documents SET deleted_at = now() WHERE id = $1`,
      [DOC_ID]
    )

    try {
      const bm25Hits = await new KnowledgeBm25Service(asDataSource(pool)).search('冷链 温控', KB_ID, 10)
      const embedding = {
        embedQuery: async () => Array.from({ length: 1024 }, (_, index) => (index === 0 ? 1 : 0)),
        getAccumulatedEmbedMs: () => 0,
        getQueryEmbedStats: () => ({ embeds: 0, cacheHits: 0 })
      }
      const vectorHits = await new KnowledgeVectorStoreService(embedding as never, asDataSource(pool))
        .similaritySearchWithScore('冷链 温控', 5, KB_ID)
      const referenceHits = await new RetrievalReferenceRecallStage(asDataSource(pool)).recall({
        knowledgeBaseId: KB_ID,
        plan: referencePlan(),
        limit: 10
      })
      const siblingHits = await new RetrievalContextStage(asDataSource(pool)).assembleEvidenceContext(
        [{
          chunkId: CHUNK_ID,
          documentId: DOC_ID,
          documentName: 'S04-生鲜冷链配送温控标准.pdf',
          content: '生鲜冷链配送温控作业标准',
          score: 1
        }],
        referencePlan()
      )

      assert.deepEqual(bm25Hits, [])
      assert.deepEqual(vectorHits, [])
      assert.deepEqual(referenceHits, [])
      assert.deepEqual(siblingHits.map((item) => item.chunkId), [CHUNK_ID])
    } finally {
      await pool.query(
        `UPDATE ${schema}.knowledge_documents SET deleted_at = NULL WHERE id = $1`,
        [DOC_ID]
      )
    }
  })

  it('兄弟片段 SQL 能在隔离 schema 上按文档取片段', async () => {
    if (schema === null) return
    const stage = new RetrievalContextStage(asDataSource(pool))

    const hits = await stage.assembleEvidenceContext(
      [
        {
          chunkId: CHUNK_ID,
          documentId: DOC_ID,
          documentName: 'S04-生鲜冷链配送温控标准.pdf',
          content: '生鲜冷链配送温控作业标准',
          score: 1
        }
      ],
      referencePlan()
    )

    assert.equal(hits.length >= 1, true)
  })
})
