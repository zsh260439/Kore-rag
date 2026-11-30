/**
 * 负责：参考/标准类支撑证据的准入与追加——只补尾部证据，不占用主检索的首位结果。
 * 不负责：参考召回的 SQL（见 reference-recall.stage）。
 * 被谁调用：knowledge-retrieval.execution.stage / reference-recall.stage。
 */

import type { KnowledgeSearchHit } from '../contracts.js'

import { computeKnowledgeEvidenceCoverage } from '../evidence-gating/knowledge-evidence-planner.js'
import type { KnowledgeQueryPlan } from '../query-understanding/knowledge-query-plan.types.js'
import { candidateToSearchHit } from './knowledge-retrieval.candidates.js'
import { attachEvidenceScore } from './knowledge-retrieval.evidence-score.js'
import type { KnowledgeRetrievalCandidate } from './knowledge-retrieval.types.js'

// ===== 1. 准入 =====

/** 证据计划要求参考文档，或用户显式点名了对象时，才开参考召回。 */
export function shouldUseReferenceRecall(plan: KnowledgeQueryPlan): boolean {
  if (plan.evidencePlan.needsReference) {
    return true
  }

  return plan.scope.objects.some((object) => object.source === 'explicit')
}

// ===== 2. 追加 =====

/**
 * 参考证据只在两种情况下进入上下文：主证据覆盖不足，或参考片段自带强召回分（>=120）。
 * 已出现过的文档不再重复补，避免整份文档占满上下文。
 */
export function includeReferenceEvidence(
  hits: KnowledgeSearchHit[],
  referenceCandidates: KnowledgeRetrievalCandidate[],
  plan: KnowledgeQueryPlan
): KnowledgeSearchHit[] {
  if (!shouldUseReferenceRecall(plan) || referenceCandidates.length === 0) {
    return hits
  }

  const selected = hits.slice(0, plan.evidencePlan.maxTopK)
  const coverage = computeKnowledgeEvidenceCoverage(selected, plan.evidencePlan)
  const seenChunkIds = new Set(selected.map((hit) => hit.chunkId))
  const seenDocumentNames = new Set(selected.map((hit) => hit.documentName))
  const candidates = referenceCandidates
    .filter((candidate) => !seenChunkIds.has(candidate.chunkId))
    .filter((candidate) => !seenDocumentNames.has(candidate.documentName))
    .map((candidate) => attachEvidenceScore(candidateToSearchHit(candidate), plan))
    .sort((left, right) => {
      const rightRecallScore = right.scoreDetail?.bm25Score ?? 0
      const leftRecallScore = left.scoreDetail?.bm25Score ?? 0
      if (rightRecallScore !== leftRecallScore) {
        return rightRecallScore - leftRecallScore
      }

      return (right.scoreDetail?.evidenceScore ?? 0) - (left.scoreDetail?.evidenceScore ?? 0)
    })

  const bestCandidate = candidates[0]
  const bestRecallScore = bestCandidate?.scoreDetail?.bm25Score ?? 0
  if (!bestCandidate || (coverage >= plan.evidencePlan.requiredCoverage && bestRecallScore < 120)) {
    return selected
  }

  if (selected.length < plan.evidencePlan.maxTopK) {
    return [...selected, bestCandidate]
  }

  return selected.map((hit, index) =>
    index === selected.length - 1 ? bestCandidate : hit
  )
}
