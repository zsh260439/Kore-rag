/**
 * 负责：确定性重排——给每个命中补证据分与 CE 分，并按固定信号优先级排序。
 * 不负责：召回与融合（见 recall.stage 与 knowledge-hybrid-ranker），也不改分数定义，只改顺序。
 * 被谁调用：knowledge-retrieval.execution.stage。
 */

import type { KnowledgeSearchHit } from '../contracts.js'

import type { KnowledgeQueryPlan } from '../query-understanding/knowledge-query-plan.types.js'
import { attachEvidenceScore } from './knowledge-retrieval.evidence-score.js'
import { getScopeObjectValues } from './knowledge-retrieval.plan-rules.js'
import { computeHitSignal, type KnowledgeHitSignal } from './knowledge-retrieval.scope-match.js'

// ===== 1. 入口 =====

export function applyDeterministicRerank(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan,
  ceScoreMap: Map<string, number> | null = null
): KnowledgeSearchHit[] {
  if (hits.length <= 1) {
    return hits
  }

  const context: RerankContext = {
    scopeTerms: getScopeObjectValues(plan),
    excludedTerms: plan.excludedTerms
  }

  return hits
    .map((hit) => attachRerankScores(hit, plan, ceScoreMap))
    .sort((left, right) => compareRerankHits(left, right, context))
}

function attachRerankScores(
  hit: KnowledgeSearchHit,
  plan: KnowledgeQueryPlan,
  ceScoreMap: Map<string, number> | null
): KnowledgeSearchHit {
  const scoredHit = attachEvidenceScore(hit, plan)
  const ceScore = ceScoreMap?.get(hit.chunkId)
  if (ceScore === undefined || !scoredHit.scoreDetail) {
    return scoredHit
  }

  return {
    ...scoredHit,
    scoreDetail: {
      ...scoredHit.scoreDetail,
      ceScore
    }
  }
}

// ===== 2. 比较链 =====

type RerankContext = {
  scopeTerms: string[]
  excludedTerms: string[]
}

function compareRerankHits(
  left: KnowledgeSearchHit,
  right: KnowledgeSearchHit,
  context: RerankContext
): number {
  // CE 是模型对 query 与 chunk 的自主相关性打分，不依赖本地词表；
  // 只要两个 chunk 都有模型分，就由模型分主导排序，避免本地规则把正确 chunk 挤出。
  const leftCeScore = left.scoreDetail?.ceScore
  const rightCeScore = right.scoreDetail?.ceScore
  if (rightCeScore !== undefined && leftCeScore !== undefined && rightCeScore !== leftCeScore) {
    return rightCeScore - leftCeScore
  }

  const signalled = compareSignalValues(
    computeHitSignal(left, context.scopeTerms, context.excludedTerms),
    computeHitSignal(right, context.scopeTerms, context.excludedTerms)
  )
  if (signalled !== null) {
    return signalled
  }

  const leftEvidenceScore = left.scoreDetail?.evidenceScore ?? 0
  const rightEvidenceScore = right.scoreDetail?.evidenceScore ?? 0
  if (rightEvidenceScore !== leftEvidenceScore) {
    return rightEvidenceScore - leftEvidenceScore
  }

  const leftFusedScore = left.scoreDetail?.fusedScore ?? 0
  const rightFusedScore = right.scoreDetail?.fusedScore ?? 0
  if (rightFusedScore !== leftFusedScore) {
    return rightFusedScore - leftFusedScore
  }

  const leftBm25Score = left.scoreDetail?.bm25Score ?? -1
  const rightBm25Score = right.scoreDetail?.bm25Score ?? -1
  if (rightBm25Score !== leftBm25Score) {
    return rightBm25Score - leftBm25Score
  }

  return right.score - left.score
}

/** 结构化编号类信号优先；返回 null 表示这一层打平，交给后续分数比较。 */
function compareSignalValues(
  left: KnowledgeHitSignal,
  right: KnowledgeHitSignal
): number | null {
  // 对带结构化编号的 query，先按完整编号覆盖做硬排序，避免邻近文档靠语义分顶上来。
  if (right.structuredFullCoverage !== left.structuredFullCoverage) {
    return right.structuredFullCoverage - left.structuredFullCoverage
  }

  // 同族不同号属于典型误召回，要比普通 fused score 更早地下沉。
  if (left.siblingIdentifierConflicts !== right.siblingIdentifierConflicts) {
    return left.siblingIdentifierConflicts - right.siblingIdentifierConflicts
  }

  if (right.fullCoverage !== left.fullCoverage) {
    return right.fullCoverage - left.fullCoverage
  }

  if (left.excludedMatches !== right.excludedMatches) {
    return left.excludedMatches - right.excludedMatches
  }

  if (right.structuredDocumentNameMatches !== left.structuredDocumentNameMatches) {
    return right.structuredDocumentNameMatches - left.structuredDocumentNameMatches
  }

  if (right.structuredTermMatches !== left.structuredTermMatches) {
    return right.structuredTermMatches - left.structuredTermMatches
  }

  if (right.documentNameMatches !== left.documentNameMatches) {
    return right.documentNameMatches - left.documentNameMatches
  }

  if (right.termMatches !== left.termMatches) {
    return right.termMatches - left.termMatches
  }

  return null
}
