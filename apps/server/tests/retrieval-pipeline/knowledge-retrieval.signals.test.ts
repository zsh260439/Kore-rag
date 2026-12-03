/**
 * 负责：召回层纯函数的确定性行为锁定——二段 RRF 融合、scope 精确匹配与编号族冲突、证据增益加权。
 * 不负责：检索主链路集成（见 knowledge-retrieval.service.test.ts）、证据门禁放行判定。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：逐字移植自基准 test/knowledge/retrieval/knowledge-retrieval.signals.test.ts，
 * 仅改 import 路径；命中类型改用 pipeline 本地契约（基准来自 share-type）。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import type { KnowledgeSearchHit } from '../../src/modules/retrieval/pipeline/contracts.js'

import {
  buildIdentifierFamilyKey,
  containsExactTerm,
  countSiblingIdentifierConflicts,
  isStructuredIdentifierTerm,
  splitScopeTerms
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.scope-match.js'
import { mergeQueryLevelRrf } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.rrf.js'
import { computeUncoveredEvidenceGain } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.evidence-score.js'
import type { KnowledgeEvidenceScore } from '../../src/modules/retrieval/pipeline/evidence-gating/knowledge-evidence-planner.types.js'

function hit(chunkId: string, score = 0.5): KnowledgeSearchHit {
  return {
    chunkId,
    documentId: `doc-${chunkId}`,
    documentName: 'demo.md',
    content: `content of ${chunkId}`,
    score
  }
}

test('mergeQueryLevelRrf keeps single-group rank order and normalizes top hit to 100', () => {
  const merged = mergeQueryLevelRrf(
    [{ label: 'semantic', hits: [hit('a'), hit('b'), hit('c')] }],
    10
  )

  assert.deepEqual(
    merged.map((item) => item.chunkId),
    ['a', 'b', 'c']
  )
  assert.equal(merged[0].score, 100)
  // RRF 原始分保留在 fusedScore，便于排查：1/(60+0+1)
  assert.equal(merged[0].scoreDetail?.fusedScore, Number((1 / 61).toFixed(8)))
})

test('mergeQueryLevelRrf sums rank scores when a chunk appears in several query groups', () => {
  const merged = mergeQueryLevelRrf(
    [
      { label: 'semantic', hits: [hit('shared', 0.2), hit('only-a')] },
      { label: 'bm25', hits: [hit('shared', 0.9), hit('only-b')] }
    ],
    10
  )

  // shared 两路都命中，RRF 累加后必然排第一
  assert.equal(merged[0].chunkId, 'shared')
  assert.equal(merged[0].score, 100)
  assert.equal(merged[0].scoreDetail?.fusedScore, Number((1 / 61 + 1 / 61).toFixed(8)))
})

test('mergeQueryLevelRrf respects limit, skips empty groups and keeps max raw score', () => {
  const withBm25 = (chunkId: string, score: number, bm25Score: number): KnowledgeSearchHit => ({
    ...hit(chunkId, score),
    scoreDetail: { matchedBy: ['bm25'], bm25Score, vectorScore: null, fusedScore: 0 }
  })

  const merged = mergeQueryLevelRrf(
    [
      { label: 'semantic', hits: [hit('x', 0.3)] },
      { label: 'empty', hits: [] },
      { label: 'bm25', hits: [withBm25('x', 0.8, 7), withBm25('y', 0.1, 3)] }
    ],
    1
  )

  assert.equal(merged.length, 1)
  assert.equal(merged[0].chunkId, 'x')
  // 同一 chunk 的原始通道分取两路最大，不被后一路覆盖
  assert.equal(merged[0].scoreDetail?.bm25Score, 7)
})

test('mergeQueryLevelRrf accepts the configured rrfK', () => {
  const merged = mergeQueryLevelRrf(
    [{ label: 'semantic', hits: [hit('a')] }],
    10,
    30
  )

  assert.equal(merged[0].scoreDetail?.fusedScore, Number((1 / 31).toFixed(8)))
})

test('containsExactTerm matches substring and word-boundary tokens, rejects empty input', () => {
  assert.equal(containsExactTerm('MD-ENE-01 的主控制阈值为 50%', 'MD-ENE-01'), true)
  assert.equal(containsExactTerm('the redis cache', 'redis'), true)
  assert.equal(containsExactTerm('redis', ''), false)
  assert.equal(containsExactTerm('', 'redis'), false)
})

test('isStructuredIdentifierTerm requires letters and digits together', () => {
  assert.equal(isStructuredIdentifierTerm('MD-ENE-01'), true)
  assert.equal(isStructuredIdentifierTerm('PDF2'), true)
  assert.equal(isStructuredIdentifierTerm('redis'), false)
  assert.equal(isStructuredIdentifierTerm('2024'), false)
})

test('buildIdentifierFamilyKey strips the trailing sequence and folds compact forms', () => {
  assert.equal(buildIdentifierFamilyKey('MD-ENE-01'), 'MD-ENE')
  assert.equal(buildIdentifierFamilyKey('md-rtl-02'), 'md-rtl')
  assert.equal(buildIdentifierFamilyKey('DOC-12-A'), 'DOC-12')
  assert.equal(buildIdentifierFamilyKey('SQL2201'), 'sql')
  assert.equal(buildIdentifierFamilyKey('plainword'), '')
})

test('splitScopeTerms keeps only identifier-like terms, normalized to lowercase', () => {
  const { structured, structuredSet } = splitScopeTerms(['MD-ENE-01', 'Redis', 'v2.1'])

  assert.deepEqual(structured, ['md-ene-01', 'v2.1'])
  assert.equal(structuredSet.has('md-ene-01'), true)
  assert.equal(structuredSet.has('redis'), false)
})

test('countSiblingIdentifierConflicts flags sibling ids but not the requested one', () => {
  // 目标 MD-RTL-02，命中文本只有兄弟编号 MD-RTL-01 → 记 1 次冲突
  assert.equal(countSiblingIdentifierConflicts('md-rtl-01.md', '阈值为 54%', ['md-rtl-02']), 1)
  // 命中文本包含目标编号 → 无冲突
  assert.equal(countSiblingIdentifierConflicts('md-rtl-02.md', 'md-rtl-02 阈值为 57%', ['md-rtl-02']), 0)
  // 没有结构化 scope 项 → 不判冲突
  assert.equal(countSiblingIdentifierConflicts('md-rtl-01.md', '阈值为 54%', []), 0)
})

test('computeUncoveredEvidenceGain weights slots > identifiers > numbers > terms and caps terms', () => {
  const evidence: KnowledgeEvidenceScore = {
    score: 0,
    coverage: 0,
    matchedIdentifiers: ['MD-ENE-01'],
    matchedNumericTerms: ['50%'],
    matchedFieldSlots: ['阈值'],
    matchedEvidenceTerms: ['a', 'b', 'c', 'd', 'e', 'f'],
    documentRole: 'primary'
  }

  const empty = {
    identifiers: new Set<string>(),
    numericTerms: new Set<string>(),
    fieldSlots: new Set<string>(),
    evidenceTerms: new Set<string>()
  }

  // 50 + 35 + 80 + min(6*10, 40)
  assert.equal(computeUncoveredEvidenceGain(evidence, empty), 205)

  const covered = {
    identifiers: new Set(['md-ene-01']),
    numericTerms: new Set<string>(),
    fieldSlots: new Set(['阈值']),
    evidenceTerms: new Set(['a', 'b', 'c', 'd', 'e'])
  }

  // 只剩数字 35 + 未覆盖证据词 1 个 10
  assert.equal(computeUncoveredEvidenceGain(evidence, covered), 45)
})
