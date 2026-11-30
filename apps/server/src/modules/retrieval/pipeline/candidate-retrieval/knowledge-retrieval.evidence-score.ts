/**
 * 负责：把证据计划打到单个命中上（证据分、命中词），以及「未覆盖证据增益」的计算。
 * 不负责：召回、排序与门禁判定；这里只回答「这个片段覆盖了哪些证据」。
 * 被谁调用：knowledge-retrieval.rerank / context-select / scope-selection / reference-evidence / context.stage。
 */

import type { KnowledgeSearchHit } from '../contracts.js'

import { uniqueTrimmedStrings } from '../internal/dedupe.js'
import { lowerSingleLine } from '../internal/text.js'
import { computeKnowledgeEvidenceScore } from '../evidence-gating/knowledge-evidence-planner.js'
import type { KnowledgeQueryPlan } from '../query-understanding/knowledge-query-plan.types.js'

// ===== 1. 命中打标 =====

/** 用证据计划给命中补 evidenceScore / matched* 字段，其余分数原样保留。 */
export function attachEvidenceScore(
  hit: KnowledgeSearchHit,
  plan: KnowledgeQueryPlan
): KnowledgeSearchHit {
  const evidence = computeKnowledgeEvidenceScore(hit, plan.evidencePlan)

  return {
    ...hit,
    scoreDetail: {
      matchedBy: hit.scoreDetail?.matchedBy ?? [],
      bm25Score: hit.scoreDetail?.bm25Score ?? null,
      vectorScore: hit.scoreDetail?.vectorScore ?? null,
      fusedScore: hit.scoreDetail?.fusedScore ?? 0,
      evidenceScore: evidence.score,
      matchedEvidenceTerms: evidence.matchedEvidenceTerms,
      matchedNumericTerms: evidence.matchedNumericTerms,
      documentRole: evidence.documentRole
    }
  }
}

/** 同文档证据补全进来的片段：标记来源，并保证分数不为 0。 */
export function markEvidenceExpansionHit(hit: KnowledgeSearchHit): KnowledgeSearchHit {
  return {
    ...hit,
    score: hit.score > 0 ? hit.score : 1,
    scoreDetail: {
      matchedBy: ['context_expansion'],
      bm25Score: hit.scoreDetail?.bm25Score ?? null,
      vectorScore: hit.scoreDetail?.vectorScore ?? null,
      fusedScore: hit.scoreDetail?.fusedScore ?? 0,
      evidenceScore: hit.scoreDetail?.evidenceScore ?? 0,
      matchedEvidenceTerms: hit.scoreDetail?.matchedEvidenceTerms ?? [],
      matchedNumericTerms: hit.scoreDetail?.matchedNumericTerms ?? [],
      documentRole: hit.scoreDetail?.documentRole
    }
  }
}

// ===== 2. 已覆盖证据 =====

export type CoveredEvidenceTerms = {
  identifiers: Set<string>
  numericTerms: Set<string>
  fieldSlots: Set<string>
  evidenceTerms: Set<string>
}

export function collectCoveredEvidenceTerms(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan['evidencePlan']
): CoveredEvidenceTerms {
  const coveredTerms: CoveredEvidenceTerms = {
    identifiers: new Set<string>(),
    numericTerms: new Set<string>(),
    fieldSlots: new Set<string>(),
    evidenceTerms: new Set<string>()
  }

  for (const hit of hits) {
    const evidence = computeKnowledgeEvidenceScore(hit, plan)
    addCoveredTerms(coveredTerms.identifiers, evidence.matchedIdentifiers)
    addCoveredTerms(coveredTerms.numericTerms, evidence.matchedNumericTerms)
    addCoveredTerms(coveredTerms.fieldSlots, evidence.matchedFieldSlots)
    addCoveredTerms(coveredTerms.evidenceTerms, evidence.matchedEvidenceTerms)
  }

  return coveredTerms
}

function addCoveredTerms(target: Set<string>, terms: string[]): void {
  for (const term of terms) {
    const normalizedTerm = lowerSingleLine(term)
    if (normalizedTerm) {
      target.add(normalizedTerm)
    }
  }
}

// ===== 3. 未覆盖增益 =====

/** 字段槽位 > 编号 > 数字 > 证据词，按重要性加权累计尚未覆盖的部分。 */
export function computeUncoveredEvidenceGain(
  evidence: ReturnType<typeof computeKnowledgeEvidenceScore>,
  coveredTerms: CoveredEvidenceTerms
): number {
  const identifierGain = countUncoveredTerms(evidence.matchedIdentifiers, coveredTerms.identifiers) * 50
  const numericGain = countUncoveredTerms(evidence.matchedNumericTerms, coveredTerms.numericTerms) * 35
  const fieldSlotGain = countUncoveredTerms(evidence.matchedFieldSlots, coveredTerms.fieldSlots) * 80
  const evidenceTermGain = Math.min(
    countUncoveredTerms(evidence.matchedEvidenceTerms, coveredTerms.evidenceTerms) * 10,
    40
  )

  return identifierGain + numericGain + fieldSlotGain + evidenceTermGain
}

function countUncoveredTerms(terms: string[], coveredTerms: Set<string>): number {
  return uniqueTrimmedStrings(terms).filter((term) => !coveredTerms.has(lowerSingleLine(term))).length
}
