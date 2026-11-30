/**
 * 负责：锁定检索编排器的装配契约——候选预算、三路召回、融合、收尾与门禁的串联顺序。
 * 不负责：各叶子阶段的内部算法（分别由 recall / rerank / gate 等用例覆盖）。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：基准无独立编排器用例；此处用结构化端口替身锁定阶段串联，防止接线错位。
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
import type {
  BaseRecallResult,
  RetrievalRecallStage
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.recall.stage.js'
import type {
  QueryRecallDomain,
  QueryRecallResult
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.run.types.js'
import { RetrievalContextStage } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.context.stage.js'
import { RetrievalExecutionStage } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.execution.stage.js'

// ===== 夹具 =====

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
    userIntent?: KnowledgeQueryPlan['executionProfile']['userIntent']
  } = {}
): KnowledgeQueryPlan {
  const userIntent = overrides.userIntent ?? 'fact_lookup'
  const scopeObjects = overrides.scopeObjects ?? []
  return {
    originalQuery: 'MD-ENE-01 的主控制阈值是多少',
    normalizedQuery: 'md-ene-01 的主控制阈值是多少',
    bm25Query: 'md-ene-01 主控制阈值',
    vectorQuery: 'md-ene-01 的主控制阈值是多少',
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
      mode: scopeObjects.length > 1 ? 'explicit_multi' : scopeObjects.length === 1 ? 'explicit_single' : 'unscoped',
      objects: scopeObjects
    },
    executionProfile: {
      userIntent,
      task: userIntent,
      scopeMode: scopeObjects.length > 1 ? 'explicit_multi' : scopeObjects.length === 1 ? 'explicit_single' : 'unscoped',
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
    bm25Score: 10,
    vectorScore: null,
    bm25Rank: 1,
    vectorRank: null,
    matchedBy: ['bm25'],
    ...overrides
  }
}

function hit(chunkId: string, overrides: Partial<KnowledgeSearchHit> = {}): KnowledgeSearchHit {
  return {
    chunkId,
    documentId: `doc-${chunkId}`,
    documentName: `${chunkId}.md`,
    content: `content of ${chunkId}`,
    score: 10,
    ...overrides
  }
}

function noSiblingDataSource(): DataSource {
  return { query: async () => [] } as unknown as DataSource
}

function recallStub(input: {
  base?: BaseRecallResult
  domains?: (domain: QueryRecallDomain) => QueryRecallResult
  reference?: KnowledgeRetrievalCandidate[]
  calls?: { base: number; domain: string[]; reference: number }
} = {}): RetrievalRecallStage {
  const calls = input.calls ?? { base: 0, domain: [], reference: 0 }
  return {
    recallBase: async () => {
      calls.base += 1
      return input.base ?? { bm25Candidates: [], vectorCandidates: [], referenceCandidates: [] }
    },
    recallDomain: async ({ domain }: { domain: QueryRecallDomain }) => {
      calls.domain.push(domain.label)
      return input.domains
        ? input.domains(domain)
        : { domain, bm25Candidates: [], vectorCandidates: [], hits: [] }
    },
    recallReference: async () => {
      calls.reference += 1
      return input.reference ?? []
    }
  } as unknown as RetrievalRecallStage
}

// ===== 1. 基础召回装配 =====

test('retrieveWithHints runs base recall once and exposes the computed candidate budget', async () => {
  const calls = { base: 0, domain: [] as string[], reference: 0 }
  const stage = new RetrievalExecutionStage(
    recallStub({
      base: {
        bm25Candidates: [candidate('b1')],
        vectorCandidates: [],
        referenceCandidates: []
      },
      calls
    }),
    new RetrievalContextStage(noSiblingDataSource())
  )

  const result = await stage.retrieveWithHints({
    knowledgeBaseId: 'kb-1',
    plan: plan(),
    hints: HINTS
  })

  assert.equal(calls.base, 1)
  assert.equal(calls.domain.length, 0)
  assert.equal(result.effectiveTopK, 4)
  assert.equal(result.candidateLimit, 20)
  assert.equal(result.secondLevelRrfApplied, false)
  assert.equal(result.evidenceExpansionApplied, false)
  assert.deepEqual(result.hits.map((item) => item.chunkId), ['b1'])
})

test('retrieveWithHints keeps hits when every channel is empty and reports blocked', async () => {
  const stage = new RetrievalExecutionStage(
    recallStub(),
    new RetrievalContextStage(noSiblingDataSource())
  )

  const result = await stage.retrieveWithHints({
    knowledgeBaseId: undefined,
    plan: plan({ evidence: { fieldSlots: ['阈值'] } }),
    hints: HINTS
  })

  assert.deepEqual(result.hits, [])
  assert.equal(result.evidenceGateStatus, 'blocked')
  assert.equal(result.ceCandidateCount, 0)
})

test('retrieveWithHints degrades instead of blocking when hits cover the scope only partially', async () => {
  const stage = new RetrievalExecutionStage(
    recallStub({
      base: {
        bm25Candidates: [candidate('b1', { content: 'MD-ENE-01 的主控制阈值为 50%' })],
        vectorCandidates: [],
        referenceCandidates: []
      }
    }),
    new RetrievalContextStage(noSiblingDataSource())
  )

  const result = await stage.retrieveWithHints({
    knowledgeBaseId: 'kb-1',
    plan: plan({
      evidence: { fieldSlots: ['主控制阈值'] },
      scopeObjects: [
        { value: 'MD-ENE-01', kind: 'identifier', source: 'explicit' },
        { value: 'MD-ENE-02', kind: 'identifier', source: 'explicit' }
      ],
      userIntent: 'comparison'
    }),
    hints: HINTS
  })

  assert.equal(result.hits.length, 1)
  assert.equal(result.scopeCoverage, 0.5)
  assert.equal(result.evidenceGateStatus, 'degraded')
})

// ===== 2. 二段 RRF =====

test('retrieveWithSecondLevelRrf falls back to the single-domain path when the plan has an explicit scope', async () => {
  let fallbackCalls = 0
  const stage = new RetrievalExecutionStage(
    recallStub(),
    new RetrievalContextStage(noSiblingDataSource())
  )

  const result = await stage.retrieveWithSecondLevelRrf({
    knowledgeBaseId: 'kb-1',
    plan: plan({
      scopeObjects: [{ value: 'MD-ENE-01', kind: 'identifier', source: 'explicit' }]
    }),
    hints: HINTS,
    fallback: async () => {
      fallbackCalls += 1
      return stage.retrieveWithHints({
        knowledgeBaseId: 'kb-1',
        plan: plan(),
        hints: HINTS
      })
    }
  })

  assert.equal(fallbackCalls, 1)
  assert.equal(result.secondLevelRrfApplied, false)
})

test('retrieveWithSecondLevelRrf recalls each domain and marks the merge as applied', async () => {
  const calls = { base: 0, domain: [] as string[], reference: 0 }
  const stage = new RetrievalExecutionStage(
    recallStub({
      domains: (domain) => ({
        domain,
        bm25Candidates: [candidate(`bm25-${domain.label}`)],
        vectorCandidates: [],
        hits: [hit(`hit-${domain.label}`)]
      }),
      calls
    }),
    new RetrievalContextStage(noSiblingDataSource())
  )
  const openPlan = plan({
    userIntent: 'open_exploration'
  })
  openPlan.normalizedQuery = '离心泵的维护要点'
  openPlan.bm25Query = '离心泵 维护要点'
  openPlan.vectorQuery = '离心泵的维护要点'

  const result = await stage.retrieveWithSecondLevelRrf({
    knowledgeBaseId: 'kb-1',
    plan: openPlan,
    hints: HINTS,
    fallback: async () => {
      throw new Error('fallback should not run when second-level RRF is eligible')
    }
  })

  assert.deepEqual(calls.domain, ['original', 'raw_query'])
  assert.equal(calls.reference, 1)
  assert.equal(result.secondLevelRrfApplied, true)
  assert.deepEqual(result.secondLevelRrfQueries, ['original', 'raw_query'])
  assert.equal(result.hits.length > 0, true)
})
