/**
 * 负责：门禁判定——计划里是否存在证据需求、覆盖率是否过门槛（pass / degraded）。
 * 不负责：覆盖率怎么算（见 .coverage）、计划怎么生成（见 .plan）。
 * 被谁调用：主文件 re-export 后由 knowledge-retrieval.service.ts、测试调用。
 *
 * 设计取舍：门禁只有两档，且**没有第三档「阻断」**。覆盖率低说明证据可能不完整，
 * 应当在提示词里要求模型说明不确定性，而不是替用户决定「不能回答」。
 * 历史上 blocked 由 scopeCoverage===0 触发，等价于「分块里没出现那个字面 token」，
 * 正确内容也会被拦掉——这是拒答率异常的主因。
 */

import type { KnowledgeQueryEvidencePlan } from '../query-understanding/knowledge-query-plan.types.js'

// ===== 1. 需求判定 =====

/** 计划里只要有编号、数字、字段槽位、证据词之一，就要求检索给出对应证据。 */
export function hasKnowledgeEvidenceRequirements(plan: KnowledgeQueryEvidencePlan): boolean {
  return Boolean(
    plan.identifiers.length ||
      plan.numericTerms.length ||
      plan.fieldSlots.length ||
      plan.evidenceTerms.length
  )
}

// ===== 2. 状态判定 =====

/**
 * 门禁只有两档：达标 pass，不达标 degraded。
 * 这里是降级不是阻断——证据不足时下游会降低结论强度，不允许直接拒答。
 */
export function resolveEvidenceGateStatus(
  coverage: number,
  plan: KnowledgeQueryEvidencePlan
): 'pass' | 'degraded' {
  return coverage < plan.requiredCoverage ? 'degraded' : 'pass'
}
