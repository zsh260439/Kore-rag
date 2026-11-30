/**
 * 负责：锁定证据门禁的放行语义——有命中不得判 blocked，覆盖率不足只降级；
 *       以及覆盖率计算、证据计划构建、文档角色推断的确定性行为。
 * 不负责：检索主链路（见 knowledge-retrieval.service.test.ts）。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：基准靠 KnowledgeRetrievalService 间接覆盖门禁；服务与 recovery/agent 未移植，
 * 这里把「low coverage with hits stays degraded instead of blocked」等门禁语义以纯函数形式补回。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import type {
  KnowledgeQueryEvidencePlan,
  KnowledgeQueryPlan
} from '../../src/modules/retrieval/pipeline/query-understanding/knowledge-query-plan.types.js'
import type { KnowledgeSearchHit } from '../../src/modules/retrieval/pipeline/contracts.js'
import {
  buildKnowledgeQueryEvidencePlan,
  computeKnowledgeEvidenceCoverage,
  computeKnowledgeEvidenceScore,
  hasKnowledgeEvidenceRequirements,
  inferDocumentRole,
  resolveEvidenceGateStatus
} from '../../src/modules/retrieval/pipeline/evidence-gating/knowledge-evidence-planner.js'
import {
  resolveEvidenceGate,
  resolveRagGateStatus
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.coverage.js'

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
    scope?: KnowledgeQueryPlan['scope']
    userIntent?: KnowledgeQueryPlan['executionProfile']['userIntent']
  } = {}
): KnowledgeQueryPlan {
  const userIntent = overrides.userIntent ?? 'comparison'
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
    scope: overrides.scope ?? { mode: 'unscoped', objects: [] },
    executionProfile: {
      userIntent,
      task: userIntent,
      scopeMode: overrides.scope?.mode ?? 'unscoped',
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

function hit(content: string, extra: Partial<KnowledgeSearchHit> = {}): KnowledgeSearchHit {
  return {
    chunkId: `chunk-${content}`,
    documentId: 'doc',
    documentName: 'doc.md',
    content,
    score: 1,
    ...extra
  }
}

// ===== 1. 门禁状态：零命中才 blocked，有命中只降级 =====

test('zero hits is the only blocked condition', () => {
  const gate = resolveRagGateStatus({
    plan: plan(),
    hits: [],
    scopeCoverage: 0,
    factCoverage: 0,
    hasEvidenceRequirements: true
  })

  assert.equal(gate, 'blocked')
})

test('low coverage with hits stays degraded instead of being blocked', () => {
  /* 判官移除后的契约：覆盖率不足只影响措辞（gateStatus=degraded），
     既不会把有命中的结果判成 blocked，也不会被一次额外模型调用改成 pass。 */
  const gate = resolveRagGateStatus({
    plan: plan({ evidence: { fieldSlots: ['阈值'] }, userIntent: 'comparison' }),
    hits: [hit('无关内容')],
    scopeCoverage: 0.2,
    factCoverage: 0.2,
    hasEvidenceRequirements: true
  })

  assert.equal(gate, 'degraded')
})

test('fully covered evidence passes the gate', () => {
  const gate = resolveEvidenceGate([hit('主控制阈值为 50%')], plan({
    evidence: { fieldSlots: ['主控制阈值'] }
  }))

  assert.equal(gate.gateStatus, 'pass')
  assert.equal(gate.factCoverage, 1)
})

test('no hard requirements but hits present is not degraded by scope coverage', () => {
  const gate = resolveRagGateStatus({
    plan: plan(),
    hits: [hit('任意内容')],
    scopeCoverage: 1,
    factCoverage: 0,
    hasEvidenceRequirements: false
  })

  assert.equal(gate, 'pass')
})

test('no hard requirements with partial scope coverage degrades', () => {
  const gate = resolveRagGateStatus({
    plan: plan(),
    hits: [hit('任意内容')],
    scopeCoverage: 0.5,
    factCoverage: 0,
    hasEvidenceRequirements: false
  })

  assert.equal(gate, 'degraded')
})

test('explicit multi-scope comparison requires full scope coverage to pass', () => {
  const multiPlan = plan({
    evidence: { fieldSlots: ['阈值'] },
    scope: {
      mode: 'explicit_multi',
      objects: [
        { value: 'MD-ENE-01', kind: 'identifier', source: 'explicit' },
        { value: 'MD-ENE-02', kind: 'identifier', source: 'explicit' }
      ]
    },
    userIntent: 'comparison'
  })

  assert.equal(
    resolveRagGateStatus({
      plan: multiPlan,
      hits: [hit('MD-ENE-01 阈值为 50%'), hit('MD-ENE-02 阈值为 60%')],
      scopeCoverage: 1,
      factCoverage: 0,
      hasEvidenceRequirements: true
    }),
    'pass'
  )
  assert.equal(
    resolveRagGateStatus({
      plan: multiPlan,
      hits: [hit('MD-ENE-01 阈值为 50%')],
      scopeCoverage: 0.5,
      factCoverage: 0,
      hasEvidenceRequirements: true
    }),
    'degraded'
  )
})

test('non-explicit multi-scope allows two thirds scope coverage', () => {
  const memoryMultiPlan = plan({
    evidence: { fieldSlots: ['阈值'] },
    scope: {
      mode: 'memory_multi',
      objects: [
        { value: 'MD-ENE-01', kind: 'identifier', source: 'memory' },
        { value: 'MD-ENE-02', kind: 'identifier', source: 'memory' },
        { value: 'MD-ENE-03', kind: 'identifier', source: 'memory' }
      ]
    },
    userIntent: 'summary'
  })

  assert.equal(
    resolveRagGateStatus({
      plan: memoryMultiPlan,
      hits: [hit('MD-ENE-01'), hit('MD-ENE-02')],
      scopeCoverage: 0.66,
      factCoverage: 0,
      hasEvidenceRequirements: true
    }),
    'pass'
  )
  assert.equal(
    resolveRagGateStatus({
      plan: memoryMultiPlan,
      hits: [hit('MD-ENE-01')],
      scopeCoverage: 0.33,
      factCoverage: 0,
      hasEvidenceRequirements: true
    }),
    'degraded'
  )
})

// ===== 2. 门禁阈值 =====

test('requiredCoverage threshold decides pass vs degraded', () => {
  const target = evidencePlan({ requiredCoverage: 0.94 })

  assert.equal(resolveEvidenceGateStatus(0.93, target), 'degraded')
  assert.equal(resolveEvidenceGateStatus(0.94, target), 'pass')
  assert.equal(resolveEvidenceGateStatus(1, target), 'pass')
})

// ===== 3. 覆盖率与打分 =====

test('coverage counts hard signals; evidence terms only when no hard requirement', () => {
  const hard = evidencePlan({
    identifiers: ['MD-ENE-01'],
    numericTerms: ['50%'],
    fieldSlots: ['阈值'],
    evidenceTerms: ['冷链']
  })
  const covering = hit('MD-ENE-01 主控制阈值为 50%')
  const partial = hit('MD-ENE-01 提到过阈值')

  assert.equal(computeKnowledgeEvidenceCoverage([covering], hard), 1)
  assert.ok(computeKnowledgeEvidenceCoverage([partial], hard) < 1)
  // 有硬需求时证据词不进分母：补一个未命中的软词不应拉低覆盖率
  assert.equal(computeKnowledgeEvidenceCoverage([covering], hard), 1)

  const soft = evidencePlan({ evidenceTerms: ['冷链', '温控'] })
  assert.equal(computeKnowledgeEvidenceCoverage([hit('冷链温控要求')], soft), 1)
  assert.equal(computeKnowledgeEvidenceCoverage([hit('只提到冷链')], soft), 0.5)
})

test('evidence score rewards structured matches over plain prose', () => {
  const target = evidencePlan({ identifiers: ['MD-ENE-01'], numericTerms: ['50%'], fieldSlots: ['阈值'] })
  const strong = computeKnowledgeEvidenceScore(hit('MD-ENE-01 主控制阈值为 50%'), target)
  const weak = computeKnowledgeEvidenceScore(hit('这是一段无关描述'), target)

  assert.ok(strong.score > weak.score)
  assert.equal(strong.matchedIdentifiers[0], 'MD-ENE-01')
  assert.equal(strong.matchedFieldSlots[0], '阈值')
})

// ===== 4. 需求判定与计划构建 =====

test('hasKnowledgeEvidenceRequirements is true only when a hard or soft signal exists', () => {
  assert.equal(hasKnowledgeEvidenceRequirements(evidencePlan()), false)
  assert.equal(hasKnowledgeEvidenceRequirements(evidencePlan({ fieldSlots: ['阈值'] })), true)
  assert.equal(hasKnowledgeEvidenceRequirements(evidencePlan({ evidenceTerms: ['冷链'] })), true)
})

test('evidence plan derives identifiers, field slots and complexity from analysis', () => {
  const built = buildKnowledgeQueryEvidencePlan({
    normalizedQuery: 'MD-ENE-01 的主控制阈值和预警值分别是多少',
    analysis: {
      intent: 'precise',
      task: 'fact_lookup',
      requestedFields: ['主控制阈值', '预警值'],
      intentReason: '',
      needsExactMatch: true,
      needsProcedure: false,
      searchPhrases: [],
      semanticQueries: [],
      requiredTerms: ['主控制阈值', '预警值'],
      optionalTerms: [],
      excludedTerms: [],
      entities: [{ kind: 'identifier', surface: 'MD-ENE-01', canonicalForm: 'MD-ENE-01' }],
      constraints: []
    },
    scopeTerms: ['MD-ENE-01'],
    optionalTerms: [],
    excludedTerms: [],
    requestedTopK: 4
  })

  assert.deepEqual(built.identifiers, ['MD-ENE-01'])
  assert.deepEqual(built.fieldSlots, ['主控制阈值', '预警值'])
  // 1 编号 + 2 字段槽位 + 2 证据词 = 5 个必需信号 → high_constraint，targetTopK 抬到 8
  assert.equal(built.complexity, 'high_constraint')
  assert.equal(built.targetTopK, 8)
})

// ===== 5. 文档角色 =====

test('document role inference recognizes reference / policy / knowledge', () => {
  assert.equal(inferDocumentRole('运维规范手册.md'), 'reference')
  assert.equal(inferDocumentRole('规范文档.md'), 'reference')
  assert.equal(inferDocumentRole('安全制度.md'), 'policy')
  assert.equal(inferDocumentRole('业务数据.md'), 'knowledge')
})
