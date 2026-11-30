/**
 * 负责：显式 scope 与字段槽位的补位——缺哪个对象/字段就换掉最弱的片段补进来。
 * 不负责：覆盖率与门禁的判定口径（见 knowledge-retrieval.coverage）。
 * 被谁调用：knowledge-retrieval.execution.stage / context.stage。
 *
 * 移植说明：逐字移植自基准 candidate-retrieval/knowledge-retrieval.scope-selection.ts，
 * 仅改 import 路径；`share-type` 的 KnowledgeSearchHit 由 pipeline 本地契约承接。
 */

import type { KnowledgeSearchHit } from '../contracts.js'

import {
  computeKnowledgeEvidenceScore,
  hasKnowledgeEvidenceRequirements
} from '../evidence-gating/knowledge-evidence-planner.js'
import type { KnowledgeQueryPlan } from '../query-understanding/knowledge-query-plan.types.js'
import { normalizeQueryText } from '../internal/text.js'
import {
  computeScopeCoverage,
  computeScopedEvidenceCoverage,
  countMissingSlotCoverage,
  resolveRagGateStatus
} from './knowledge-retrieval.coverage.js'
import { attachEvidenceScore } from './knowledge-retrieval.evidence-score.js'
import {
  collectCoveredScopeObjects,
  filterHitsForScope,
  hitMatchesScopeObject
} from './knowledge-retrieval.scope-match.js'

// ===== 1. 多对象 scope 补位 =====

/** 多对象问题要求每个对象都在上下文里出现；名额满时替换掉只覆盖已覆盖对象的重复片段。 */
export function ensureScopeObjectCoverage(
  selectedHits: KnowledgeSearchHit[],
  rankedCandidates: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan
): KnowledgeSearchHit[] {
  const scopeObjects = plan.scope.objects.map((object) => object.value)
  if (scopeObjects.length <= 1 || selectedHits.length === 0) {
    return selectedHits
  }

  const selected = [...selectedHits]
  const selectedChunkIds = new Set(selected.map((hit) => hit.chunkId))
  const coveredObjects = collectCoveredScopeObjects(selected, scopeObjects)
  const missingObjects = scopeObjects.filter((term) => !coveredObjects.has(normalizeQueryText(term, { lower: true })))
  if (missingObjects.length === 0) {
    return selected
  }

  for (const missingObject of missingObjects) {
    const candidate = rankedCandidates
      .filter((hit) => !selectedChunkIds.has(hit.chunkId))
      .find((hit) => hitMatchesScopeObject(hit, missingObject))
    if (!candidate) {
      continue
    }

    const scoredCandidate = attachEvidenceScore(candidate, plan)
    const coveredKey = normalizeQueryText(missingObject, { lower: true })
    if (selected.length < plan.evidencePlan.maxTopK) {
      selected.push(scoredCandidate)
      selectedChunkIds.add(scoredCandidate.chunkId)
      coveredObjects.add(coveredKey)
      continue
    }

    const replaceIndex = findReplaceableDuplicateHitIndex(selected, scopeObjects, coveredObjects)
    if (replaceIndex < 0) {
      continue
    }

    selectedChunkIds.delete(selected[replaceIndex].chunkId)
    selected[replaceIndex] = scoredCandidate
    selectedChunkIds.add(scoredCandidate.chunkId)
    coveredObjects.add(coveredKey)
  }

  return selected
}

/** 只换「同文档有多条」且「覆盖对象都已被覆盖」的片段里证据分最低的那条。 */
function findReplaceableDuplicateHitIndex(
  hits: KnowledgeSearchHit[],
  scopeObjects: string[],
  coveredObjects: Set<string>
): number {
  const documentCounts = new Map<string, number>()
  for (const hit of hits) {
    documentCounts.set(hit.documentId, (documentCounts.get(hit.documentId) ?? 0) + 1)
  }

  let replaceIndex = -1
  let replaceScore = Number.POSITIVE_INFINITY
  hits.forEach((hit, index) => {
    if ((documentCounts.get(hit.documentId) ?? 0) <= 1) {
      return
    }

    const hitObjects = scopeObjects.filter((object) => hitMatchesScopeObject(hit, object))
    const hasOnlyCoveredObjects = hitObjects.every((object) =>
      coveredObjects.has(normalizeQueryText(object, { lower: true }))
    )
    if (!hasOnlyCoveredObjects) {
      return
    }

    const score = hit.scoreDetail?.evidenceScore ?? hit.score ?? 0
    if (score < replaceScore) {
      replaceScore = score
      replaceIndex = index
    }
  })

  return replaceIndex
}

// ===== 2. 字段槽位补位 =====

/** 在候选池里挑「能补上该槽位、且顺带覆盖最多缺失槽位」的片段。 */
export function selectBestFieldSlotCandidate(
  candidates: KnowledgeSearchHit[],
  slot: string,
  coveredSlots: Set<string>,
  plan: KnowledgeQueryPlan
): { hit: KnowledgeSearchHit; slots: string[] } | null {
  return candidates
    .map((hit) => ({
      hit: attachEvidenceScore(hit, plan),
      slots: computeKnowledgeEvidenceScore(hit, plan.evidencePlan).matchedFieldSlots
    }))
    .filter((item) => item.slots.includes(slot))
    .sort((left, right) =>
      countMissingSlotCoverage(right.slots, coveredSlots) - countMissingSlotCoverage(left.slots, coveredSlots) ||
      (right.hit.scoreDetail?.evidenceScore ?? 0) - (left.hit.scoreDetail?.evidenceScore ?? 0) ||
      right.hit.score - left.hit.score
    )[0] ?? null
}

// ===== 3. 显式单对象收敛 =====

/**
 * 显式单对象问题：如果按 scope 过滤后门禁能过，就丢掉 scope 外的片段；
 * 否则保持原样（宁可多给邻居文档，也不让证据直接变空）。
 */
export function constrainFinalEvidenceToExplicitScope(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan
): KnowledgeSearchHit[] {
  if (
    plan.executionProfile.scopeMode !== 'explicit_single' ||
    plan.evidencePlan.needsReference ||
    hits.length === 0
  ) {
    return hits
  }

  const scopeObjects = plan.scope.objects.map((object) => object.value)
  const scopedHits = filterHitsForScope(hits, scopeObjects)
  if (scopedHits.length === 0) {
    return hits
  }

  const scopedCoverage = computeScopedEvidenceCoverage(scopedHits, plan)
  const scopedScopeCoverage = computeScopeCoverage(scopedHits, plan)
  const scopedGateStatus = resolveRagGateStatus({
    plan,
    hits: scopedHits,
    scopeCoverage: scopedScopeCoverage,
    factCoverage: scopedCoverage,
    hasEvidenceRequirements: hasKnowledgeEvidenceRequirements(plan.evidencePlan)
  })

  return scopedGateStatus === 'pass' ? scopedHits : hits
}
