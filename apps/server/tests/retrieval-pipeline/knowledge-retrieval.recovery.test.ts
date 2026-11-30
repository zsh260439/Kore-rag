/**
 * 负责：锁定恢复阶段的触发条件——只在弱证据时改写，强证据不发起第二次模型调用。
 * 不负责：改写内容质量（那由 query engine 自己的测试覆盖）。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：逐字移植自基准 test/knowledge/retrieval/knowledge-retrieval.recovery.test.ts，
 * 仅改 import 路径；Nest 服务改为普通 class 后直接 new。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import { RetrievalExpansionStage } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.expansion.stage.js'
import type { RetrievalRun } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.run.types.js'
import type {
  KnowledgeQueryPlan,
  KnowledgeQueryRetrievalHints
} from '../../src/modules/retrieval/pipeline/query-understanding/knowledge-query-plan.types.js'
import type { KnowledgeSearchHit } from '../../src/modules/retrieval/pipeline/contracts.js'

function plan(overrides: Partial<KnowledgeQueryPlan> = {}): KnowledgeQueryPlan {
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
    excludedTerms: [],
    retrievalHintTerms: [],
    droppedRetrievalHintTerms: [],
    retrievalHintConflict: false,
    scope: { mode: 'unscoped', objects: [] },
    executionProfile: {
      userIntent: 'open_exploration',
      task: 'open_exploration',
      scopeMode: 'unscoped',
      retrievalMode: 'hybrid',
      answerMode: 'rag'
    },
    evidencePlan: {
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
    fallbackRetrieval: null,
    ...overrides
  }
}

function hit(chunkId: string): KnowledgeSearchHit {
  return {
    chunkId,
    documentId: `doc-${chunkId}`,
    documentName: `${chunkId}.md`,
    content: chunkId,
    score: 1
  }
}

type BuildPlanCall = { enableAnalysis?: boolean; forceAnalysis?: boolean; analysisMode?: string }

function run(overrides: {
  plan: KnowledgeQueryPlan
  hits: KnowledgeSearchHit[]
  gateStatus: 'pass' | 'degraded' | 'blocked'
}): { run: RetrievalRun; buildPlanCalls: BuildPlanCall[] } {
  const buildPlanCalls: BuildPlanCall[] = []
  const hints: KnowledgeQueryRetrievalHints = overrides.plan.retrieval
  const retrievalRun: RetrievalRun = {
    knowledgeBaseId: undefined,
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
    plan: overrides.plan,
    result: {
      hints,
      bm25Candidates: [],
      vectorCandidates: [],
      hits: overrides.hits,
      effectiveTopK: 4,
      candidateLimit: 20,
      ceCandidateCount: 0,
      candidateDocumentNames: overrides.hits.map((item) => item.documentName),
      ceRerankMs: 0,
      secondLevelRrfApplied: false,
      secondLevelRrfQueries: [],
      scopeCoverage: overrides.hits.length > 0 ? 1 : 0,
      factCoverage: 0,
      evidenceExpansionApplied: false,
      evidenceGateStatus: overrides.gateStatus
    },
    isGeneralIntentRoute: false,
    queryAnalysisMs: 0,
    ceMs: 0,
    recoveryRetrievalCount: 0,
    retrieveSecondLevel: async () => {
      return {
        hints,
        bm25Candidates: [],
        vectorCandidates: [],
        hits: overrides.hits,
        effectiveTopK: 4,
        candidateLimit: 20,
        ceCandidateCount: 0,
        candidateDocumentNames: overrides.hits.map((item) => item.documentName),
        ceRerankMs: 0,
        secondLevelRrfApplied: false,
        secondLevelRrfQueries: [],
        scopeCoverage: 1,
        factCoverage: 1,
        evidenceExpansionApplied: false,
        evidenceGateStatus: 'pass'
      }
    }
  }

  return { run: retrievalRun, buildPlanCalls }
}

function stageFor(
  fixture: { run: RetrievalRun; buildPlanCalls: BuildPlanCall[] },
  rewrittenPlan: KnowledgeQueryPlan
): RetrievalExpansionStage {
  return new RetrievalExpansionStage({
    queryEngine: {
      buildPlan: async (_query: string, options: BuildPlanCall) => {
        fixture.buildPlanCalls.push(options)
        return rewrittenPlan
      }
    } as never,
    context: { buildAgentCandidateHits: async () => [] } as never
  })
}

test('weak evidence triggers exactly one forced rewrite', async () => {
  const fixture = run({ plan: plan(), hits: [], gateStatus: 'blocked' })

  await stageFor(fixture, plan()).applyRecoveryRewrite(fixture.run)

  assert.equal(fixture.buildPlanCalls.length, 1)
  assert.equal(fixture.buildPlanCalls[0].enableAnalysis, true)
  assert.equal(fixture.buildPlanCalls[0].forceAnalysis, true)
  assert.equal(fixture.buildPlanCalls[0].analysisMode, 'rewrite')
  assert.equal(fixture.run.recoveryRetrievalCount, 1)
})

test('passing evidence does not trigger rewrite', async () => {
  // 必须用 fact_lookup + fieldSlots 才能通过 isRecoverableSemanticQuery；
  // 否则会在前置守卫处提前返回，测不到 isWeakEvidence 这一层。
  const strongPlan = plan({
    executionProfile: {
      ...plan().executionProfile,
      userIntent: 'fact_lookup',
      task: 'fact_lookup'
    },
    evidencePlan: {
      ...plan().evidencePlan,
      fieldSlots: ['阈值']
    }
  })
  const fixture = run({ plan: strongPlan, hits: [hit('a')], gateStatus: 'pass' })

  await stageFor(fixture, strongPlan).applyRecoveryRewrite(fixture.run)

  assert.equal(fixture.buildPlanCalls.length, 0)
  assert.equal(fixture.run.recoveryRetrievalCount, 0)
})

test('explicitly disabling rewrite blocks the recovery channel', async () => {
  const fixture = run({ plan: plan(), hits: [], gateStatus: 'blocked' })
  fixture.run.options.allowRewrite = false

  await stageFor(fixture, plan()).applyRecoveryRewrite(fixture.run)

  assert.equal(fixture.buildPlanCalls.length, 0)
})

test('general intent with hits is released without extra model calls', () => {
  const fixture = run({ plan: plan(), hits: [hit('a')], gateStatus: 'degraded' })
  fixture.run.isGeneralIntentRoute = true

  new RetrievalExpansionStage({
    queryEngine: {} as never,
    context: { buildAgentCandidateHits: async () => [] } as never
  }).applyGeneralIntentReady(fixture.run)

  assert.equal(fixture.run.result.evidenceGateStatus, 'pass')
  assert.equal(fixture.run.result.scopeCoverage, 1)
  assert.equal(fixture.run.result.factCoverage, 1)
})
