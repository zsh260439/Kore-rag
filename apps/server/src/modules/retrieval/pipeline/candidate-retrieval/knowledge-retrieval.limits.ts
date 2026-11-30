/**
 * 负责：候选规模计算——基础候选上限、CE 候选放大、融合后候选上限。
 * 不负责：召回本身与权重归一（权重在 knowledge-hybrid-ranker）。
 * 被谁调用：knowledge-retrieval.execution.stage。
 */

import { shouldApplyCeRerank } from './knowledge-ce-ranker.js'
import type { KnowledgeQueryPlan, KnowledgeQueryRetrievalHints } from '../query-understanding/knowledge-query-plan.types.js'

// ===== 1. 常量 =====

/**
 * CE 候选放大：factor 与下限对精确值查询、复杂查询原本各有一套常量，实测取值相同（6 / 40），
 * 已合并为一套。若将来两类查询要分预算，在这里拆开并各自命名。
 */
const CE_CANDIDATE_FACTOR = 6
const CE_MIN_CANDIDATES = 40
const MAX_MERGED_CANDIDATES = 80

// ===== 2. 上限计算 =====

export function resolveCandidateLimit(topK: number, hints: KnowledgeQueryRetrievalHints): number {
  const scaled = Math.max(1, Math.floor(topK)) * hints.candidateMultiplier

  return Math.min(
    Math.max(scaled, hints.minCandidateLimit),
    hints.maxCandidateLimit
  )
}

/** 触发 CE 时把候选池放大到足够模型挑选的规模，但不超过目标上限。 */
export function resolveCeCandidateLimit(
  baseCandidateLimit: number,
  topK: number,
  hints: KnowledgeQueryRetrievalHints,
  plan: KnowledgeQueryPlan
): number {
  if (!shouldApplyCeRerank(plan)) {
    return baseCandidateLimit
  }

  const expandedLimit = Math.max(
    baseCandidateLimit,
    topK * CE_CANDIDATE_FACTOR,
    CE_MIN_CANDIDATES
  )
  return Math.min(expandedLimit, hints.maxCandidateLimit, MAX_MERGED_CANDIDATES)
}

export function resolveMergedCandidateLimit(
  candidateLimit: number,
  plan: KnowledgeQueryPlan
): number {
  if (shouldApplyCeRerank(plan)) {
    return Math.min(candidateLimit, MAX_MERGED_CANDIDATES)
  }

  return Math.min(candidateLimit, plan.evidencePlan.maxTopK * CE_CANDIDATE_FACTOR)
}
