/**
 * 负责：锁定本次迁移的执行/选段层行为——候选上限三档、二段 RRF 合并、context 选段同文档多样性、debug 统计守恒。
 * 不负责：recall/rerank 的召回打分（见 knowledge-retrieval.recall-rerank.test.ts）、证据门禁放行判定。
 * 被谁调用：`pnpm exec vitest run apps/server/tests/retrieval-pipeline`。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import type { DataSource } from 'typeorm'

import type {
  KnowledgeQueryEvidencePlan,
  KnowledgeQueryPlan,
  KnowledgeQueryRetrievalHints
} from '../../src/modules/retrieval/pipeline/query-understanding/knowledge-query-plan.types.js'
import type { KnowledgeSearchHit } from '../../src/modules/retrieval/pipeline/contracts.js'
import type {
  KnowledgeRetrievalCandidate
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.types.js'
import type {
  RetrievalExecutionResult,
  RetrievalRun
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.run.types.js'
import {
  resolveCandidateLimit,
  resolveCeCandidateLimit,
  resolveMergedCandidateLimit
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.limits.js'
import { mergeQueryLevelRrf } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.rrf.js'
import { RetrievalContextStage } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.context.stage.js'
import { buildSearchDebugInfo } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.debug.js'
import {
  buildSecondLevelQueryDomains,
  shouldUseSecondLevelRrf
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.query-domain.js'

// ===== fixture =====

const HINTS: KnowledgeQueryRetrievalHints = {
  mode: 'hybrid',
  bm25Weight: 1,
  vectorWeight: 1,
  candidateMultiplier: 4,
  minCandidateLimit: 20,
  maxCandidateLimit: 80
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

function plan(overrides: {
  evidence?: Partial<KnowledgeQueryEvidencePlan>
  userIntent?: KnowledgeQueryPlan['executionProfile']['userIntent']
  originalQuery?: string
  scope?: KnowledgeQueryPlan['scope']
} = {}): KnowledgeQueryPlan {
  const userIntent = overrides.userIntent ?? 'fact_lookup'
  return {
    originalQuery: overrides.originalQuery ?? 'q',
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
    excludedTerms: [],
    retrievalHintTerms: [],
    droppedRetrievalHintTerms: [],
    retrievalHintConflict: false,
    scope: overrides.scope ?? { mode: 'unscoped', objects: [] },
    executionProfile: {
      userIntent,
      task: userIntent,
      scopeMode: overrides.scope?.mode ?? 'unscoped',
      retrievalMode: 'hybrid',
      answerMode: 'rag'
    },
    evidencePlan: evidencePlan(overrides.evidence),
    retrieval: HINTS,
    fallbackRetrieval: null
  }
}

function hit(chunkId: string, documentId: string, content: string, score = 1): KnowledgeSearchHit {
  return {
    chunkId,
    documentId,
    documentName: `${documentId}.md`,
    content,
    score
  }
}

function candidate(chunkId: string, documentId: string): KnowledgeRetrievalCandidate {
  return {
    chunkId,
    documentId,
    documentName: `${documentId}.md`,
    content: `content of ${chunkId}`,
    sequence: 1,
    sectionPath: null,
    primaryTitle: null,
    bm25Score: 10,
    vectorScore: null,
    bm25Rank: 1,
    vectorRank: null,
    matchedBy: ['bm25']
  }
}

// ===== 1. 候选上限三档 =====

test('candidate limits: base scales with topK and clamps to hints bounds', () => {
  // topK=4 × 4 = 16，低于下限 20 → 取下限
  assert.equal(resolveCandidateLimit(4, HINTS), 20)
  // topK=10 × 4 = 40，落在 [20, 80] → 取 40
  assert.equal(resolveCandidateLimit(10, HINTS), 40)
  // topK=50 × 4 = 200，超过上限 80 → 取上限
  assert.equal(resolveCandidateLimit(50, HINTS), 80)
})

test('candidate limits: CE expansion applies only to CE-triggering plans', () => {
  // single_fact 且无编号 → 不触发 CE，原样返回
  assert.equal(resolveCeCandidateLimit(20, 4, HINTS, plan()), 20)

  // multi_fact → 触发 CE：max(20, 4×6=24, 40) = 40
  const ceplan = plan({ evidence: { complexity: 'multi_fact' } })
  assert.equal(resolveCeCandidateLimit(20, 4, HINTS, ceplan), 40)
  // 已有基础上限高于 40 时不缩水
  assert.equal(resolveCeCandidateLimit(60, 10, HINTS, ceplan), 60)
  // 上限仍受 maxCandidateLimit 与 MAX_MERGED_CANDIDATES=80 约束
  assert.equal(resolveCeCandidateLimit(70, 20, HINTS, ceplan), 80)
})

test('candidate limits: merged limit caps CE pool at 80 and non-CE pool at maxTopK×6', () => {
  assert.equal(resolveMergedCandidateLimit(60, plan({ evidence: { complexity: 'multi_fact' } })), 60)
  assert.equal(resolveMergedCandidateLimit(200, plan({ evidence: { complexity: 'multi_fact' } })), 80)
  // 非 CE：min(candidateLimit, maxTopK×6) = min(60, 8×6=48) = 48
  assert.equal(resolveMergedCandidateLimit(60, plan({ evidence: { maxTopK: 8 } })), 48)
})

// ===== 2. 二段 RRF 合并 =====

test('query domains: explicit scope blocks second-level RRF and dedupes identical queries', () => {
  const unscoped = plan()
  const domains = buildSecondLevelQueryDomains(unscoped)
  // bm25Query/vectorQuery 与 normalizedQuery 相同 → 第二个域被判重丢弃
  assert.deepEqual(domains.map((domain) => domain.label), ['original'])
  assert.equal(shouldUseSecondLevelRrf(unscoped, domains), true)

  const scoped = plan({
    scope: {
      mode: 'explicit_single',
      objects: [{ value: 'DOCX-ENE-01', kind: 'identifier', source: 'explicit' }]
    }
  })
  assert.equal(shouldUseSecondLevelRrf(scoped, buildSecondLevelQueryDomains(scoped)), false)
})

test('query domains: open route collapses to one semantic domain', () => {
  const openPlan = {
    ...plan(),
    analysis: { queryTypeRoute: 'open' } as KnowledgeQueryPlan['analysis']
  }
  const domains = buildSecondLevelQueryDomains(openPlan)
  assert.deepEqual(domains.map((domain) => domain.label), ['semantic_query'])
})

test('second-level RRF sums rank scores across domains and normalizes top hit to 100', () => {
  const merged = mergeQueryLevelRrf(
    [
      { label: 'rewritten', hits: [hit('shared', 'd1', 'same'), hit('a-only', 'd1', 'a')] },
      { label: 'original', hits: [hit('shared', 'd1', 'same'), hit('b-only', 'd2', 'b')] }
    ],
    10
  )

  // shared 在两个域都排第 1：1/61 + 1/61 最高，归一化到 100
  assert.equal(merged[0].chunkId, 'shared')
  assert.equal(merged[0].score, 100)
  // 原始 RRF 分保留在 fusedScore（两位小数归一前的高精度）
  assert.equal(merged[0].scoreDetail?.fusedScore, Number((2 / 61).toFixed(8)))
  // a-only 与 b-only 各命中一个域第 2 位，分数相同，按原始 score 兜底后都低于 shared
  assert.deepEqual(merged.map((item) => item.chunkId).slice(1).sort(), ['a-only', 'b-only'])
  assert.equal(merged.length, 3)
})

test('second-level RRF respects limit and keeps highest-scoring hit', () => {
  const merged = mergeQueryLevelRrf(
    [
      { label: 'rewritten', hits: [hit('x', 'd1', 'x'), hit('y', 'd1', 'y')] },
      { label: 'original', hits: [hit('y', 'd1', 'y')] }
    ],
    1
  )
  // y 在两个域都命中（1/62 + 1/61）> x（1/61），limit=1 只留 y
  assert.deepEqual(merged.map((item) => item.chunkId), ['y'])
})

// ===== 3. context 选段同文档多样性 =====

test('context stage picks one seed per document before filling same-document siblings', async () => {
  const stage = new RetrievalContextStage({ query: async () => [] } as unknown as DataSource)
  const hits = [
    hit('a-1', 'a', 'a first'),
    hit('a-2', 'a', 'a second'),
    hit('b-1', 'b', 'b first'),
    hit('b-2', 'b', 'b second'),
    hit('c-1', 'c', 'c first')
  ]
  // targetTopK=4，覆盖率要求满足时不再补兄弟片段
  const selected = await stage.assembleEvidenceContext(
    hits,
    plan({ evidence: { targetTopK: 4, maxTopK: 8, requiredCoverage: 0 } })
  )

  // 先每文档取首条（a-1/b-1/c-1），再补 a 的第二条
  assert.deepEqual(selected.map((item) => item.chunkId), ['a-1', 'b-1', 'c-1', 'a-2'])
  assert.equal(new Set(selected.slice(0, 3).map((item) => item.documentId)).size, 3)
})

test('context stage drops duplicate content so one document cannot flood the context', async () => {
  const stage = new RetrievalContextStage({ query: async () => [] } as unknown as DataSource)
  const hits = [
    hit('a-1', 'a', 'identical text'),
    hit('a-2', 'a', 'identical text'),
    hit('b-1', 'b', 'b only')
  ]
  const selected = await stage.assembleEvidenceContext(
    hits,
    plan({ evidence: { targetTopK: 4, maxTopK: 8, requiredCoverage: 0 } })
  )
  // a-2 与 a-1 文本相同被丢弃，避免重复文本占满上下文
  assert.deepEqual(selected.map((item) => item.chunkId), ['a-1', 'b-1'])
})

// ===== 4. debug 统计守恒 =====

function executionResult(overrides: Partial<RetrievalExecutionResult> = {}): RetrievalExecutionResult {
  return {
    hints: HINTS,
    bm25Candidates: [candidate('a-1', 'a'), candidate('a-2', 'a')],
    vectorCandidates: [candidate('b-1', 'b')],
    hits: [hit('a-1', 'a', 'a first'), hit('b-1', 'b', 'b first')],
    effectiveTopK: 4,
    candidateLimit: 20,
    ceCandidateCount: 3,
    candidateDocumentNames: ['a.md', 'b.md'],
    ceRerankMs: 0,
    secondLevelRrfApplied: false,
    secondLevelRrfQueries: [],
    scopeCoverage: 1,
    factCoverage: 0,
    evidenceExpansionApplied: false,
    evidenceGateStatus: 'pass',
    ...overrides
  }
}

function run(overrides: Partial<RetrievalRun> = {}): RetrievalRun {
  return {
    knowledgeBaseId: 'kb-1',
    query: 'q',
    topK: 4,
    options: {
      runtimeConfig: {
        retrieval: {
          previewTopK: 20,
          workspaceTopK: 4,
          candidateMultiplier: 4,
          minCandidateLimit: 20,
          maxCandidateLimit: 80,
          bm25Weight: 1,
          vectorWeight: 1,
          queryAnalysisEnabled: true,
          queryAnalysisTemperature: 0
        },
        answer: { temperature: 0 }
      }
    },
    plan: plan({ evidence: { targetTopK: 4, maxTopK: 8 } }),
    result: executionResult(),
    isGeneralIntentRoute: false,
    queryAnalysisMs: 12,
    ceMs: 34,
    recoveryRetrievalCount: 0,
    retrieveSecondLevel: async () => executionResult(),
    ...overrides
  }
}

test('debug info keeps funnel counts consistent with the execution result', () => {
  const result = executionResult()
  const debug = buildSearchDebugInfo(run({ result }), 56, 7)

  // 守恒：命中数与候选数组长度一致，候选上限与 CE 数量原样透传
  assert.equal(debug.bm25HitCount, result.bm25Candidates.length)
  assert.equal(debug.vectorHitCount, result.vectorCandidates.length)
  assert.equal(debug.candidateLimit, result.candidateLimit)
  assert.equal(debug.ceCandidateCount, result.ceCandidateCount)
  assert.equal(debug.effectiveTopK, result.effectiveTopK)
  // 文档名来自重排候选，不重复计数
  assert.equal(debug.candidateDocumentNames?.length, result.candidateDocumentNames.length)
  // 覆盖率与门禁结论来自同一份 result
  assert.equal(debug.scopeCoverage, result.scopeCoverage)
  assert.equal(debug.factCoverage, result.factCoverage)
  assert.equal(debug.evidenceGateStatus, result.evidenceGateStatus)
  // 阶段耗时全部来自入参，不做二次计算
  assert.deepEqual(debug.stageTimingsMs, {
    queryAnalysis: 12,
    retrieval: 56,
    embedding: 7,
    ce: 34
  })
  // 已废弃字段固定为 false，不伪造 fallback
  assert.equal(debug.fallbackApplied, false)
})

test('debug info default embedding timing is zero and reflects second-level RRF state', () => {
  const result = executionResult({
    secondLevelRrfApplied: true,
    secondLevelRrfQueries: ['rewritten', 'original']
  })
  const debug = buildSearchDebugInfo(run({ result }), 20)

  assert.equal(debug.stageTimingsMs?.embedding, 0)
  assert.equal(debug.secondLevelRrfApplied, true)
  assert.deepEqual(debug.secondLevelRrfQueries, ['rewritten', 'original'])
})
