/**
 * 负责：scope 覆盖率、证据覆盖率与门禁状态的单一判定口径（主链路与 Agent 观测节点共用）。
 * 不负责：命中筛选与选段（见 scope-selection / context-select），也不修改命中对象。
 * 被谁调用：knowledge-retrieval.service（evaluateEvidenceGate）、execution.stage、expansion.stage、plan-rules。
 */

import type { KnowledgeSearchHit } from '../contracts.js'

import { normalizeQueryText } from '../internal/text.js'
import {
  computeKnowledgeEvidenceCoverage,
  computeKnowledgeEvidenceScore,
  hasKnowledgeEvidenceRequirements,
  resolveEvidenceGateStatus
} from '../evidence-gating/knowledge-evidence-planner.js'
import type { KnowledgeQueryPlan } from '../query-understanding/knowledge-query-plan.types.js'
import { hitMatchesScopeObject } from './knowledge-retrieval.scope-match.js'

// ===== 1. scope 覆盖率 =====

/** 显式 scope 对象的覆盖比例；没有 scope 视为全覆盖。 */
export function computeScopeCoverage(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan
): number {
  if (plan.scope.objects.length === 0) {
    return 1
  }

  const covered = new Set<string>()
  for (const object of plan.scope.objects) {
    if (hits.some((hit) => hitMatchesScopeObject(hit, object.value))) {
      covered.add(normalizeQueryText(object.value, { lower: true }))
    }
  }

  return Number((covered.size / plan.scope.objects.length).toFixed(4))
}

/** 多对象问题的放行阈值：显式多对象必须全覆盖，其余允许 2/3。 */
export function resolveRequiredScopeCoverage(plan: KnowledgeQueryPlan): number {
  if (plan.scope.objects.length <= 1) {
    return 1
  }

  if (plan.executionProfile.scopeMode === 'explicit_multi') {
    return 1
  }

  return 0.66
}

// ===== 2. 证据覆盖率 =====

/** 有 scope 且要求具体字段时，只统计 scope 内片段的证据覆盖，避免邻近文档蹭分。 */
export function computeScopedEvidenceCoverage(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan
): number {
  const scopeObjects = plan.scope.objects.map((object) => object.value)
  if (scopeObjects.length === 0 || plan.evidencePlan.fieldSlots.length === 0) {
    return computeKnowledgeEvidenceCoverage(hits, plan.evidencePlan)
  }

  const scopedHits = hits.filter((hit) =>
    scopeObjects.some((object) => hitMatchesScopeObject(hit, object))
  )
  return computeKnowledgeEvidenceCoverage(scopedHits, plan.evidencePlan)
}

export function collectCoveredFieldSlots(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan
): Set<string> {
  const covered = new Set<string>()
  for (const hit of hits) {
    for (const slot of computeKnowledgeEvidenceScore(hit, plan.evidencePlan).matchedFieldSlots) {
      covered.add(slot)
    }
  }
  return covered
}

export function countMissingSlotCoverage(slots: string[], coveredSlots: Set<string>): number {
  return slots.filter((slot) => !coveredSlots.has(slot)).length
}

/** 覆盖已满时挑选最该被替换掉的片段：优先换掉不贡献任何必需字段、证据分最低的。 */
export function findFieldSlotReplaceIndex(
  hits: KnowledgeSearchHit[],
  coveredSlots: Set<string>,
  plan: KnowledgeQueryPlan
): number {
  let replaceIndex = -1
  let replaceScore = Number.POSITIVE_INFINITY

  for (let index = 0; index < hits.length; index += 1) {
    const matchedSlots = computeKnowledgeEvidenceScore(hits[index], plan.evidencePlan).matchedFieldSlots
    if (matchedSlots.some((slot) => coveredSlots.has(slot))) {
      continue
    }

    const score = hits[index].scoreDetail?.evidenceScore ?? hits[index].score
    if (score < replaceScore) {
      replaceScore = score
      replaceIndex = index
    }
  }

  return replaceIndex
}

// ===== 3. 门禁状态 =====

/**
 * 门禁状态只有一个真正的「阻断」条件：一条命中都没有。
 * 其余情况一律在 pass / degraded 之间取值——覆盖率低意味着证据可能不完整，
 * 由提示词要求模型说明不确定性，而不是替用户决定「不能回答」。
 *
 * 历史包袱：旧实现里 scopeCoverage===0 会返回 blocked，等价于「分块中没出现那个字面 token」，
 * 内容正确的分块只要换个措辞就被拦掉，是拒答率异常与「答非所问」的主要来源。
 */
export function resolveRagGateStatus(input: {
  plan: KnowledgeQueryPlan
  hits: KnowledgeSearchHit[]
  scopeCoverage: number
  factCoverage: number
  hasEvidenceRequirements: boolean
}): 'pass' | 'degraded' | 'blocked' {
  if (input.hits.length === 0) {
    return 'blocked'
  }

  if (!input.hasEvidenceRequirements) {
    // 没有可核对的硬需求时，只要有命中就不该判为「证据不足」。
    return input.scopeCoverage >= 1 ? 'pass' : 'degraded'
  }

  const hasScope = input.plan.scope.objects.length > 0
  const scopeDriven =
    input.plan.executionProfile.userIntent === 'comparison' ||
    input.plan.executionProfile.userIntent === 'summary'
  if (hasScope && scopeDriven) {
    return input.scopeCoverage >= resolveRequiredScopeCoverage(input.plan) ? 'pass' : 'degraded'
  }

  return resolveEvidenceGateStatus(input.factCoverage, input.plan.evidencePlan)
}

/** 评估一组命中的门禁结果；Agent 的 observe 节点与补证据后复核都走这里。 */
export function resolveEvidenceGate(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan
): { gateStatus: 'pass' | 'degraded' | 'blocked'; scopeCoverage: number; factCoverage: number } {
  const hasEvidenceRequirements = hasKnowledgeEvidenceRequirements(plan.evidencePlan)
  const factCoverage = hasEvidenceRequirements
    ? computeScopedEvidenceCoverage(hits, plan)
    : 0
  const scopeCoverage = computeScopeCoverage(hits, plan)
  const gateStatus = resolveRagGateStatus({
    plan,
    hits,
    scopeCoverage,
    factCoverage,
    hasEvidenceRequirements
  })
  return { gateStatus, scopeCoverage, factCoverage }
}
