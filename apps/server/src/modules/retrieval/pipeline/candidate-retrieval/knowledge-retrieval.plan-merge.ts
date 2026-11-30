/**
 * 负责：把「意图 Agent 计划」与「LLM 改写分析」合并成一份查询计划（只做去重合并，不做本地字段推断）。
 * 不负责：生成计划本身（见 knowledge-query-engine），也不改写路由结论。
 * 被谁调用：knowledge-retrieval.expansion.stage。
 */

import type { KnowledgeIntentAgentQueryPlan } from '../contracts.js'

import { dedupeByKey } from '../internal/dedupe.js'
import { compactKey } from '../internal/text.js'
import type { KnowledgeQueryAnalysis } from '../query-understanding/knowledge-query-plan.types.js'

// ===== 1. 合并入口 =====

export function mergeIntentAgentAndRewritePlan(
  intentPlan: KnowledgeIntentAgentQueryPlan,
  rewriteAnalysis: KnowledgeQueryAnalysis | null
): KnowledgeIntentAgentQueryPlan {
  const rewriteIdentifiers = rewriteAnalysis?.entities
    .filter((entity) => entity.kind === 'identifier')
    .map((entity) => entity.canonicalForm) ?? []

  const routeType = intentPlan.routeType
  const rewriteTerms = rewriteAnalysis?.requiredTerms ?? []
  const mergedConditions = uniqueByCompactKey([
    ...intentPlan.requiredTerms,
    ...rewriteTerms
  ], 4)
  const mergedSemanticQuery = uniqueByCompactKey([
    ...intentPlan.semanticQueries,
    ...(rewriteAnalysis?.semanticQueries ?? [])
  ], 1)

  return {
    ...intentPlan,
    identifiers: uniqueByCompactKey(
      [...intentPlan.identifiers, ...rewriteIdentifiers], 8
    ),
    requestedFields: routeType === 'deterministic'
      ? intentPlan.requestedFields
      : [],
    requiredTerms: routeType === 'open' || routeType === 'general'
      ? mergedConditions
      : [],
    optionalTerms: [],
    searchPhrases: [],
    semanticQueries: routeType === 'open' || routeType === 'general'
      ? mergedSemanticQuery
      : [],
    excludedTerms: [],
    assertionValue: routeType === 'deterministic'
      ? intentPlan.assertionValue
      : null
  }
}

// ===== 2. 归一去重 =====

/** 按「NFKC + 小写 + 去空白」判重，保留首次出现的写法，最多取 limit 条。 */
function uniqueByCompactKey(values: string[], limit: number): string[] {
  return dedupeByKey(values.map((value) => value.trim()).filter(Boolean), compactKey)
    .slice(0, limit)
}
