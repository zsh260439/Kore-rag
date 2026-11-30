/**
 * 负责：二段 RRF 的查询域构造——把同一问题拆成「改写 query / 原始 query」两个独立召回域并去重。
 * 不负责：真正的召回与打分（见 recall.stage），也不做 RRF 合并（见 knowledge-retrieval.rrf）。
 * 被谁调用：knowledge-retrieval.execution.stage。
 */

import { uniqueTrimmedStrings } from '../internal/dedupe.js'
import { lowerSingleLine } from '../internal/text.js'
import type { KnowledgeQueryPlan } from '../query-understanding/knowledge-query-plan.types.js'
import { getScopeObjectValues, isOpenSemanticQuery } from './knowledge-retrieval.plan-rules.js'
import type { QueryRecallDomain } from './knowledge-retrieval.run.types.js'

// ===== 1. 是否需要二段 =====

const MAX_SECOND_LEVEL_QUERY_DOMAINS = 6

/** 显式 scope 的问题不允许发散成多域，避免邻近文档借第二个域挤进来。 */
export function shouldUseSecondLevelRrf(
  plan: KnowledgeQueryPlan,
  domains: QueryRecallDomain[]
): boolean {
  return (
    domains.length > 0 &&
    plan.scope.objects.length === 0 &&
    (domains.length > 1 || isOpenSemanticQuery(plan))
  )
}

// ===== 2. 域构造 =====

export function buildSecondLevelQueryDomains(plan: KnowledgeQueryPlan): QueryRecallDomain[] {
  const analysis = plan.analysis
  if (analysis?.queryTypeRoute === 'open') {
    return [{
      label: 'semantic_query',
      bm25Query: plan.bm25Query,
      vectorQuery: plan.vectorQuery
    }]
  }

  const domains: QueryRecallDomain[] = []
  addQueryDomain(domains, {
    label: analysis ? 'rewritten' : 'original',
    bm25Query: plan.bm25Query,
    vectorQuery: plan.vectorQuery
  })
  addQueryDomain(domains, {
    label: analysis ? 'original' : 'raw_query',
    bm25Query: uniqueTrimmedStrings([plan.normalizedQuery, ...getScopeObjectValues(plan)]).join(' '),
    vectorQuery: plan.normalizedQuery
  })

  return domains.slice(0, MAX_SECOND_LEVEL_QUERY_DOMAINS)
}

/** 空 query 与重复域直接丢弃，避免同一 query 被 RRF 计两次。 */
function addQueryDomain(domains: QueryRecallDomain[], domain: QueryRecallDomain): void {
  const bm25Query = domain.bm25Query.trim()
  const vectorQuery = domain.vectorQuery.trim()
  if (!bm25Query || !vectorQuery) {
    return
  }

  const key = `${lowerSingleLine(bm25Query)}\n${lowerSingleLine(vectorQuery)}`
  if (domains.some((item) => `${lowerSingleLine(item.bm25Query)}\n${lowerSingleLine(item.vectorQuery)}` === key)) {
    return
  }

  domains.push({
    label: domain.label,
    bm25Query,
    vectorQuery
  })
}
