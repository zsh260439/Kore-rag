/**
 * 负责：锁定 scope 选择优先级——缺对象时先补名额，名额满只替换重复文档里证据分最低的片段。
 * 不负责：覆盖率与门禁口径（见 knowledge-evidence-gate.test.ts）。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：逐字移植自基准 test/knowledge/retrieval/knowledge-retrieval.scope-selection.test.ts，
 * 仅改 import 路径与命中类型来源。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import type { KnowledgeSearchHit } from '../../src/modules/retrieval/pipeline/contracts.js'
import type { KnowledgeQueryPlan } from '../../src/modules/retrieval/pipeline/query-understanding/knowledge-query-plan.types.js'
import {
  ensureScopeObjectCoverage,
  selectBestFieldSlotCandidate
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.scope-selection.js'

function plan(overrides: {
  objects: Array<{ value: string; kind: 'identifier' | 'filename'; source: 'explicit' | 'memory' }>
  maxTopK?: number
}): KnowledgeQueryPlan {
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
    scopeTerms: overrides.objects.map((object) => object.value),
    excludedTerms: [],
    retrievalHintTerms: [],
    droppedRetrievalHintTerms: [],
    retrievalHintConflict: false,
    scope: { mode: 'explicit_multi', objects: overrides.objects },
    executionProfile: {
      userIntent: 'comparison',
      task: 'comparison',
      scopeMode: 'explicit_multi',
      retrievalMode: 'hybrid',
      answerMode: 'rag'
    },
    evidencePlan: {
      identifiers: overrides.objects.map((object) => object.value),
      numericTerms: [],
      fieldSlots: [],
      evidenceTerms: [],
      evidenceIncomplete: false,
      referenceTerms: [],
      complexity: 'multi_fact',
      needsReference: false,
      targetTopK: 4,
      maxTopK: overrides.maxTopK ?? 4,
      requiredCoverage: 1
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

function hit(
  chunkId: string,
  content: string,
  score: number,
  documentId = `doc-${chunkId}`
): KnowledgeSearchHit {
  return {
    chunkId,
    documentId,
    documentName: `${chunkId}.md`,
    content,
    score
  }
}

test('missing scope object is appended while a slot is still free', () => {
  const target = plan({
    objects: [
      { value: 'MD-ENE-01', kind: 'identifier', source: 'explicit' },
      { value: 'MD-RTL-01', kind: 'identifier', source: 'explicit' }
    ],
    maxTopK: 4
  })
  const selected = [hit('a-1', 'MD-ENE-01 阈值 50%', 90)]
  const candidates = [
    hit('b-1', 'MD-RTL-01 阈值 54%', 80),
    hit('a-2', 'MD-ENE-01 备注', 70)
  ]

  const result = ensureScopeObjectCoverage(selected, candidates, target)

  assert.deepEqual(result.map((item) => item.chunkId), ['a-1', 'b-1'])
})

test('when full, only a duplicate-document chunk covering already-covered objects is replaced', () => {
  const target = plan({
    objects: [
      { value: 'MD-ENE-01', kind: 'identifier', source: 'explicit' },
      { value: 'MD-RTL-01', kind: 'identifier', source: 'explicit' }
    ],
    maxTopK: 2
  })
  const selected = [
    hit('a-1', 'MD-ENE-01 阈值 50%', 90, 'doc-a'),
    hit('a-2', 'MD-ENE-01 附录', 10, 'doc-a')
  ]
  const candidates = [hit('b-1', 'MD-RTL-01 阈值 54%', 80)]

  const result = ensureScopeObjectCoverage(selected, candidates, target)

  // a-2 与 a-1 同文档、只覆盖已覆盖对象且证据分最低，被 b-1 替换
  assert.deepEqual(result.map((item) => item.chunkId), ['a-1', 'b-1'])
})

test('a unique chunk is never replaced even when the scope is still missing', () => {
  const target = plan({
    objects: [
      { value: 'MD-ENE-01', kind: 'identifier', source: 'explicit' },
      { value: 'MD-RTL-01', kind: 'identifier', source: 'explicit' }
    ],
    maxTopK: 1
  })
  const selected = [hit('a-1', 'MD-ENE-01 阈值 50%', 90)]
  const candidates = [hit('b-1', 'MD-RTL-01 阈值 54%', 80)]

  const result = ensureScopeObjectCoverage(selected, candidates, target)

  assert.deepEqual(result.map((item) => item.chunkId), ['a-1'])
})

test('field slot candidate prefers covering more missing slots, then higher score', () => {
  const target = plan({
    objects: [{ value: 'MD-ENE-01', kind: 'identifier', source: 'explicit' }],
    maxTopK: 4
  })
  target.evidencePlan.fieldSlots = ['阈值', '动作码']

  const candidates = [
    hit('only-threshold', 'MD-ENE-01 阈值 50%', 99),
    hit('both', 'MD-ENE-01 阈值 50% 动作码 A1', 60)
  ]

  const result = selectBestFieldSlotCandidate(candidates, '阈值', new Set(), target)

  assert.equal(result?.hit.chunkId, 'both')
  assert.deepEqual(result?.slots.sort(), ['动作码', '阈值'].sort())
})
