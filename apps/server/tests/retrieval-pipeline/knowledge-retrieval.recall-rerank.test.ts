/**
 * 负责：锁定召回层三个阶段的行为——单查询域 BM25+向量融合、参考通道并行召回、
 *       rerank 的 CE 分优先与确定性回退。
 * 不负责：SQL 正确性（参考召回只在假 DataSource 上验证调用契约）与主链路编排。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：逐字迁移自基准 recall.stage / reference-recall.stage / rerank，
 * 基准对应测试依赖 Nest 容器与真实 PG，这里用结构化端口替身锁定同样的行为契约。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'
import type { DataSource } from 'typeorm'

import type { KnowledgeSearchHit } from '../../src/modules/retrieval/pipeline/contracts.js'
import type {
  KnowledgeQueryEvidencePlan,
  KnowledgeQueryPlan,
  KnowledgeQueryRetrievalHints
} from '../../src/modules/retrieval/pipeline/query-understanding/knowledge-query-plan.types.js'
import type { KnowledgeRetrievalCandidate } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.types.js'
import {
  RetrievalRecallStage,
  type KnowledgeBm25RecallPort,
  type KnowledgeVectorStorePort
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.recall.stage.js'
import { RetrievalReferenceRecallStage } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.reference-recall.stage.js'
import { applyDeterministicRerank } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.rerank.js'

// ===== 夹具 =====

/** 只实现本阶段实际调用的 query 方法，其余 DataSource 成员不参与被测行为。 */
function fakeDataSource<T>(query: (sql: string, parameters?: unknown[]) => Promise<T>): DataSource {
  return { query } as unknown as DataSource
}

function evidencePlan(overrides: Partial<KnowledgeQueryEvidencePlan> = {}): KnowledgeQueryEvidencePlan {
  return {
    identifiers: [],
    numericTerms: [],
    fieldSlots: [],
    evidenceTerms: [],
    evidenceIncomplete: false,
    referenceTerms: [],
    complexity: 'single_fact',
    needsReference: false,
    targetTopK: 4,
    maxTopK: 8,
    requiredCoverage: 0.9,
    ...overrides
  }
}

function plan(
  overrides: {
    evidence?: Partial<KnowledgeQueryEvidencePlan>
    scopeObjects?: KnowledgeQueryPlan['scope']['objects']
    excludedTerms?: string[]
  } = {}
): KnowledgeQueryPlan {
  const scope = {
    mode: overrides.scopeObjects?.length ? ('explicit_single' as const) : ('unscoped' as const),
    objects: overrides.scopeObjects ?? []
  }
  return {
    originalQuery: 'q',
    normalizedQuery: 'q',
    bm25Query: 'q',
    vectorQuery: 'q',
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
    excludedTerms: overrides.excludedTerms ?? [],
    retrievalHintTerms: [],
    droppedRetrievalHintTerms: [],
    retrievalHintConflict: false,
    scope,
    executionProfile: {
      userIntent: 'comparison',
      task: 'comparison',
      scopeMode: scope.mode,
      retrievalMode: 'hybrid',
      answerMode: 'rag'
    },
    evidencePlan: evidencePlan(overrides.evidence),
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

const HINTS: KnowledgeQueryRetrievalHints = {
  mode: 'hybrid',
  bm25Weight: 1,
  vectorWeight: 1,
  candidateMultiplier: 4,
  minCandidateLimit: 20,
  maxCandidateLimit: 80
}

function candidate(chunkId: string, overrides: Partial<KnowledgeRetrievalCandidate> = {}): KnowledgeRetrievalCandidate {
  return {
    chunkId,
    documentId: `doc-${chunkId}`,
    documentName: `${chunkId}.md`,
    content: `content of ${chunkId}`,
    sequence: 0,
    sectionPath: null,
    primaryTitle: null,
    bm25Score: 1,
    vectorScore: null,
    bm25Rank: 1,
    vectorRank: null,
    matchedBy: ['bm25'],
    ...overrides
  }
}

function vectorDoc(chunkId: string) {
  return {
    id: chunkId,
    pageContent: `content of ${chunkId}`,
    metadata: { documentId: `doc-${chunkId}`, documentName: `${chunkId}.md`, sequence: 0 }
  }
}

// ===== 1. 单查询域 BM25+向量融合 =====

test('recallDomain fuses bm25 and vector branches and keeps shared chunk with both channels', async () => {
  const bm25: KnowledgeBm25RecallPort = {
    search: async () => [candidate('shared'), candidate('bm25-only')]
  }
  const vectorStore: KnowledgeVectorStorePort = {
    similaritySearchWithScore: async () => [
      [vectorDoc('shared'), 0.9],
      [vectorDoc('vector-only'), 0.5]
    ]
  }
  const stage = new RetrievalRecallStage(
    bm25,
    vectorStore,
    new RetrievalReferenceRecallStage(fakeDataSource(async <T>() => [] as unknown as T))
  )

  const result = await stage.recallDomain({
    knowledgeBaseId: 'kb-1',
    domain: { label: 'semantic', bm25Query: 'bq', vectorQuery: 'vq' },
    hints: HINTS,
    limit: 2
  })

  assert.equal(result.domain.label, 'semantic')
  assert.equal(result.bm25Candidates.length, 2)
  assert.equal(result.vectorCandidates.length, 2)
  // shared 在两路都排第一，融合分最高；limit=2 只留前两条
  assert.deepEqual(result.hits.map((item) => item.chunkId), ['shared', 'bm25-only'])
  assert.deepEqual(result.hits[0].scoreDetail?.matchedBy, ['bm25', 'vector'])
  assert.equal(result.hits[0].scoreDetail?.vectorScore, 90)
})

test('recallDomain maps vector score to percent and ranks by recall order', async () => {
  const stage = new RetrievalRecallStage(
    { search: async () => [] },
    {
      similaritySearchWithScore: async () => [
        [vectorDoc('first'), 0.812345],
        [vectorDoc('second'), 0.4]
      ]
    },
    new RetrievalReferenceRecallStage(fakeDataSource(async <T>() => [] as unknown as T))
  )

  const result = await stage.recallDomain({
    knowledgeBaseId: undefined,
    domain: { label: 'semantic', bm25Query: 'bq', vectorQuery: 'vq' },
    hints: HINTS,
    limit: 10
  })

  assert.equal(result.vectorCandidates[0].vectorScore, 81.2345)
  assert.equal(result.vectorCandidates[0].vectorRank, 1)
  assert.equal(result.vectorCandidates[1].vectorRank, 2)
  assert.deepEqual(result.hits.map((item) => item.chunkId), ['first', 'second'])
})

// ===== 2. 参考通道并行召回 =====

test('recallBase starts bm25, vector and reference channels in parallel', async () => {
  const started: string[] = []
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })

  const bm25: KnowledgeBm25RecallPort = {
    search: async () => {
      started.push('bm25')
      await gate
      return [candidate('bm25')]
    }
  }
  const vectorStore: KnowledgeVectorStorePort = {
    similaritySearchWithScore: async () => {
      started.push('vector')
      await gate
      return [[vectorDoc('vector'), 0.7]]
    }
  }
  const reference = new RetrievalReferenceRecallStage(fakeDataSource(async <T>() => {
    started.push('reference')
    await gate
    return [] as unknown as T
  }))
  const stage = new RetrievalRecallStage(bm25, vectorStore, reference)

  const pending = stage.recallBase({
    knowledgeBaseId: 'kb-1',
    plan: plan({
      evidence: { needsReference: true, evidenceTerms: ['DOCX-ENE-01'] },
      scopeObjects: [{ value: 'DOCX-ENE-01', kind: 'identifier', source: 'explicit' }]
    }),
    limit: 10
  })

  // 三个通道都必须先启动，否则就不是并行
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.deepEqual(started, ['bm25', 'vector', 'reference'])

  release()
  const result = await pending
  assert.deepEqual(result.bm25Candidates.map((item) => item.chunkId), ['bm25'])
  assert.deepEqual(result.vectorCandidates.map((item) => item.chunkId), ['vector'])
  assert.deepEqual(result.referenceCandidates, [])
})

test('reference recall returns nothing when the plan does not need reference docs', async () => {
  let queries = 0
  const reference = new RetrievalReferenceRecallStage(fakeDataSource(async <T>() => {
    queries += 1
    return [] as unknown as T
  }))

  const result = await reference.recall({
    knowledgeBaseId: undefined,
    plan: plan({ evidence: { needsReference: false } }),
    limit: 10
  })

  assert.deepEqual(result, [])
  assert.equal(queries, 0)
})

test('reference recall scores role rows ahead of pure evidence hits', async () => {
  const rows = [
    {
      chunkId: 'evidence-only',
      documentId: 'doc-a',
      documentName: '业务说明.md',
      sequence: 3,
      sectionPath: null,
      primaryTitle: null,
      content: 'DOCX-ENE-01 说明',
      roleNameScore: 0,
      evidenceMatchCount: 1
    },
    {
      chunkId: 'role-hit',
      documentId: 'doc-b',
      documentName: '接口规范.md',
      sequence: 3,
      sectionPath: null,
      primaryTitle: null,
      content: 'DOCX-ENE-01 规范',
      roleNameScore: 4,
      evidenceMatchCount: 1
    }
  ]
  const reference = new RetrievalReferenceRecallStage(fakeDataSource(async <T>() => rows as unknown as T))

  const result = await reference.recall({
    knowledgeBaseId: undefined,
    plan: plan({
      scopeObjects: [{ value: 'DOCX-ENE-01', kind: 'identifier', source: 'explicit' }],
      evidence: { needsReference: true }
    }),
    limit: 10
  })

  assert.deepEqual(result.map((item) => item.chunkId), ['role-hit', 'evidence-only'])
  assert.equal(result[0].bm25Rank, 1)
  assert.deepEqual(result[0].matchedBy, ['bm25'])
  assert.equal(result[0].vectorScore, null)
  // role-hit = 证据分 10（reference 角色）+ 命中数 1*5 + 角色分 4*12；evidence-only = 0 + 1*5
  assert.equal(result[0].bm25Score, 63)
  assert.equal(result[1].bm25Score, 5)
})

test('reference recall boosts the first chunks of a document', async () => {
  const rows = [3, 1, 0].map((sequence) => ({
    chunkId: `chunk-${sequence}`,
    documentId: `doc-${sequence}`,
    documentName: `规范-${sequence}.md`,
    sequence,
    sectionPath: null,
    primaryTitle: null,
    content: 'DOCX-ENE-01 内容',
    roleNameScore: 0,
    evidenceMatchCount: 1
  }))
  const reference = new RetrievalReferenceRecallStage(fakeDataSource(async <T>() => rows as unknown as T))

  const result = await reference.recall({
    knowledgeBaseId: undefined,
    plan: plan({
      scopeObjects: [{ value: 'DOCX-ENE-01', kind: 'identifier', source: 'explicit' }],
      evidence: { needsReference: true, identifiers: ['DOCX-ENE-01'] }
    }),
    limit: 10
  })

  // 证据分 45（编号 35 + 证据词 10）+ 命中数 1*5，再按 sequence 0/1/3 分别加 45/10/0
  assert.deepEqual(result.map((item) => item.chunkId), ['chunk-0', 'chunk-1', 'chunk-3'])
  assert.deepEqual(result.map((item) => item.bm25Score), [95, 60, 50])
})

test('reference recall keeps only one chunk per document name', async () => {
  const rows = [
    { chunkId: 'spec-a-0', documentName: '接口规范.md', sequence: 0 },
    { chunkId: 'spec-a-1', documentName: '接口规范.md', sequence: 1 },
    { chunkId: 'spec-b-0', documentName: '测试规范.md', sequence: 0 }
  ].map((row) => ({
    ...row,
    documentId: `doc-${row.chunkId}`,
    sectionPath: null,
    primaryTitle: null,
    content: 'DOCX-ENE-01 内容',
    roleNameScore: 4,
    evidenceMatchCount: 1
  }))
  const reference = new RetrievalReferenceRecallStage(fakeDataSource(async <T>() => rows as unknown as T))

  const result = await reference.recall({
    knowledgeBaseId: undefined,
    plan: plan({
      scopeObjects: [{ value: 'DOCX-ENE-01', kind: 'identifier', source: 'explicit' }],
      evidence: { needsReference: true, identifiers: ['DOCX-ENE-01'] }
    }),
    limit: 10
  })

  assert.deepEqual(result.map((item) => item.chunkId), ['spec-a-0', 'spec-b-0'])
})

// ===== 3. rerank：CE 分优先与确定性回退 =====

function hit(chunkId: string, overrides: Partial<KnowledgeSearchHit> = {}): KnowledgeSearchHit {
  return {
    chunkId,
    documentId: `doc-${chunkId}`,
    documentName: `${chunkId}.md`,
    content: `content of ${chunkId}`,
    score: 1,
    scoreDetail: {
      matchedBy: ['bm25'],
      bm25Score: 1,
      vectorScore: null,
      fusedScore: 1
    },
    ...overrides
  }
}

test('rerank lets CE scores override local scope signals', () => {
  const scoped = plan({
    scopeObjects: [{ value: 'DOCX-ENE-01', kind: 'identifier', source: 'explicit' }]
  })
  // local-hit 命中 scope 编号（本地信号更强），model-hit 只在 CE 上占优
  const localHit = hit('local-hit', {
    content: 'DOCX-ENE-01 本地规则命中',
    scoreDetail: { matchedBy: ['bm25'], bm25Score: 9, vectorScore: null, fusedScore: 9 }
  })
  const modelHit = hit('model-hit', {
    scoreDetail: { matchedBy: ['bm25'], bm25Score: 1, vectorScore: null, fusedScore: 1 }
  })

  const reranked = applyDeterministicRerank(
    [localHit, modelHit],
    scoped,
    new Map([
      ['local-hit', 0.2],
      ['model-hit', 0.9]
    ])
  )

  assert.deepEqual(reranked.map((item) => item.chunkId), ['model-hit', 'local-hit'])
  assert.equal(reranked[0].scoreDetail?.ceScore, 0.9)
  assert.equal(reranked[1].scoreDetail?.ceScore, 0.2)
})

test('rerank keeps scope coverage order when no CE scores exist', () => {
  const scoped = plan({
    scopeObjects: [{ value: 'DOCX-ENE-01', kind: 'identifier', source: 'explicit' }]
  })
  const offScope = hit('off-scope', {
    scoreDetail: { matchedBy: ['bm25'], bm25Score: 5, vectorScore: null, fusedScore: 5 }
  })
  const onScope = hit('on-scope', {
    content: 'DOCX-ENE-01 目标编号',
    scoreDetail: { matchedBy: ['bm25'], bm25Score: 1, vectorScore: null, fusedScore: 1 }
  })

  const reranked = applyDeterministicRerank([offScope, onScope], scoped)

  assert.deepEqual(reranked.map((item) => item.chunkId), ['on-scope', 'off-scope'])
  assert.equal(reranked[0].scoreDetail?.ceScore, undefined)
})

test('rerank falls back to fused score when no CE and no signals differ', () => {
  const unscoped = plan()
  const lowFused = hit('low-fused', {
    score: 100,
    scoreDetail: { matchedBy: ['vector'], bm25Score: null, vectorScore: null, fusedScore: 1 }
  })
  const highFused = hit('high-fused', {
    score: 1,
    scoreDetail: { matchedBy: ['vector'], bm25Score: null, vectorScore: null, fusedScore: 3 }
  })

  const reranked = applyDeterministicRerank([lowFused, highFused], unscoped)

  assert.deepEqual(reranked.map((item) => item.chunkId), ['high-fused', 'low-fused'])
})

test('rerank falls back to bm25 score when fused scores tie', () => {
  const lowBm25 = hit('low-bm25', {
    score: 100,
    scoreDetail: { matchedBy: ['bm25'], bm25Score: 1, vectorScore: null, fusedScore: 2 }
  })
  const highBm25 = hit('high-bm25', {
    score: 1,
    scoreDetail: { matchedBy: ['bm25'], bm25Score: 9, vectorScore: null, fusedScore: 2 }
  })

  const reranked = applyDeterministicRerank([lowBm25, highBm25], plan())

  assert.deepEqual(reranked.map((item) => item.chunkId), ['high-bm25', 'low-bm25'])
})

test('rerank falls back to raw hit score when every score detail ties', () => {
  const detail = { matchedBy: ['bm25' as const], bm25Score: 1, vectorScore: null, fusedScore: 2 }
  const lowScore = hit('low-score', { score: 1, scoreDetail: { ...detail } })
  const highScore = hit('high-score', { score: 5, scoreDetail: { ...detail } })

  const reranked = applyDeterministicRerank([lowScore, highScore], plan())

  assert.deepEqual(reranked.map((item) => item.chunkId), ['high-score', 'low-score'])
})

test('rerank leaves a single hit untouched', () => {
  const only = hit('only')
  const reranked = applyDeterministicRerank([only], plan(), new Map([['only', 0.9]]))

  assert.equal(reranked[0], only)
  assert.equal(reranked[0].scoreDetail?.ceScore, undefined)
})
