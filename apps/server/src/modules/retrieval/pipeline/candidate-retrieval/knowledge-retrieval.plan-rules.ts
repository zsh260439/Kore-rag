/**
 * 负责：检索计划上的纯判定——是否开放语义题、证据是否偏弱、是否需要补证，以及弱证据预算扩张。
 * 不负责：真正执行召回或调用模型（那是 expansion.stage 的职责）。
 * 被谁调用：knowledge-retrieval.service / expansion.stage / rerank。
 */

import { hasKnowledgeEvidenceRequirements } from '../evidence-gating/knowledge-evidence-planner.js'
import type {
  KnowledgeQueryPlan,
  KnowledgeQueryRetrievalHints
} from '../query-understanding/knowledge-query-plan.types.js'
import { resolveRequiredScopeCoverage } from './knowledge-retrieval.coverage.js'
import type { RetrievalExecutionResult } from './knowledge-retrieval.run.types.js'

const WEAK_EVIDENCE_MAX_MULTIPLIER_STEP = 2

// ===== 1. 计划取值 =====

export function getScopeObjectValues(plan: KnowledgeQueryPlan): string[] {
  return plan.scope.objects.map((object) => object.value)
}

// ===== 2. 语义题判定 =====

/** 开放语义题：没有明确字段槽位，也不是比较/总结/边界判定这类结构化任务。 */
export function isOpenSemanticQuery(plan: KnowledgeQueryPlan): boolean {
  return plan.evidencePlan.fieldSlots.length === 0 &&
    !['comparison', 'summary', 'boundary_decision'].includes(plan.executionProfile.userIntent)
}

function isDeterministicFieldQuery(plan: KnowledgeQueryPlan): boolean {
  return plan.executionProfile.userIntent === 'fact_lookup' &&
    plan.evidencePlan.fieldSlots.length > 0
}

export function isRecoverableSemanticQuery(plan: KnowledgeQueryPlan): boolean {
  return isDeterministicFieldQuery(plan) || isOpenSemanticQuery(plan)
}

// ===== 3. 证据强弱 =====

/** 证据偏弱：门禁没过，或证据计划本身要求补全。scope 驱动的问题天然有界，不参与判定。 */
export function isWeakEvidence(
  plan: KnowledgeQueryPlan,
  result: RetrievalExecutionResult
): boolean {
  if (
    (plan.executionProfile.userIntent === 'comparison' || plan.executionProfile.userIntent === 'summary') &&
    plan.scope.objects.length > 0 &&
    result.scopeCoverage >= resolveRequiredScopeCoverage(plan) &&
    result.hits.length > 0
  ) {
    return false
  }

  return (
    result.evidenceGateStatus !== 'pass' ||
    !hasKnowledgeEvidenceRequirements(plan.evidencePlan) ||
    plan.evidencePlan.evidenceIncomplete
  )
}

// ===== 4. 补证触发 =====

export function shouldTriggerAgentSupplement(
  plan: KnowledgeQueryPlan,
  result: RetrievalExecutionResult
): boolean {
  return result.hits.length === 0 ||
    (plan.scope.objects.length > 0 && result.scopeCoverage === 0)
}

// ===== 5. 弱证据预算扩张 =====

/** 弱证据时抬高上下文预算；候选倍数随之放大，但不超过总候选上限。 */
export function expandWeakEvidenceRetrieval(
  plan: KnowledgeQueryPlan,
  requestedTopK: number
): {
  plan: KnowledgeQueryPlan
  hints: KnowledgeQueryRetrievalHints
} {
  const targetTopK = Math.min(
    Math.max(plan.evidencePlan.targetTopK, requestedTopK, 8),
    10
  )
  const candidateMultiplier = Math.max(
    plan.retrieval.candidateMultiplier,
    Math.min(
      plan.retrieval.candidateMultiplier + WEAK_EVIDENCE_MAX_MULTIPLIER_STEP,
      Math.ceil(plan.retrieval.maxCandidateLimit / targetTopK)
    )
  )

  return {
    plan: {
      ...plan,
      evidencePlan: {
        ...plan.evidencePlan,
        targetTopK,
        maxTopK: Math.min(Math.max(plan.evidencePlan.maxTopK, targetTopK + 2), 10)
      }
    },
    hints: {
      ...plan.retrieval,
      candidateMultiplier
    }
  }
}
