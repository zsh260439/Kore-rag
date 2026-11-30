/**
 * 负责：把 LLM 分析结果（或意图 agent 计划）收敛成 KnowledgeQueryAnalysis，并派生约束词 / 排除词。
 * 不负责：作用域对象解析与提示词过滤（见 .rules）、计划字段拼装（见 .plan）、词表（见 .terms）。
 * 被谁调用：knowledge-query-engine.plan.ts 的 assembleKnowledgeQueryPlan。
 */

import type { KnowledgeIntentAgentQueryPlan } from '../contracts.js'

import { uniqueStrings } from '../internal/dedupe.js'
import { normalizeQueryText } from '../internal/text.js'

import { buildMeaningfulExpansionKey, extractStructuredHints } from './knowledge-query-engine.terms.js'
import type { KnowledgeQueryAnalysis, KnowledgeQueryConstraint } from './knowledge-query-plan.types.js'

// ===== 1. 意图计划 → 分析结果 =====

/** 意图 agent 已经给出结构化计划时，绕过 LLM 分析，直接映射成同构的分析结果。 */
export function convertIntentAgentPlan(plan: KnowledgeIntentAgentQueryPlan): KnowledgeQueryAnalysis {
  return {
    queryTypeRoute: plan.routeType,
    intent: plan.task === 'general' || plan.task === 'open_exploration' ? 'exploratory' : 'hybrid',
    task: plan.task,
    requestedFields: plan.requestedFields,
    intentReason: plan.intentReason,
    needsExactMatch: plan.task === 'fact_lookup' || plan.task === 'comparison',
    needsProcedure: plan.task === 'procedure',
    searchPhrases: plan.searchPhrases,
    semanticQueries: plan.semanticQueries,
    requiredTerms: plan.requiredTerms,
    optionalTerms: plan.optionalTerms,
    excludedTerms: plan.excludedTerms,
    entities: plan.identifiers.map((identifier) => ({
      kind: 'identifier' as const,
      surface: identifier,
      canonicalForm: identifier
    })),
    constraints: plan.assertionValue
      ? [{
          operator: 'must_equal',
          value: plan.assertionValue.value
        }]
      : []
  }
}

// ===== 2. 仅抽取模式 =====

/** `analysisMode === 'extract'`：只保留实体与约束，砍掉所有改写文本。 */
export function restrictAnalysisToExtraction(
  analysis: KnowledgeQueryAnalysis | null
): KnowledgeQueryAnalysis | null {
  if (!analysis) {
    return null
  }

  return {
    ...analysis,
    searchPhrases: [],
    semanticQueries: [],
    requiredTerms: [],
    optionalTerms: [],
    excludedTerms: []
  }
}

// ===== 3. 扩展清洗 =====

/** 宽泛问题的扩展上限：宽泛问题一旦放开改写就会退化成同义反复。 */
const BROAD_QUERY_LIMITS = { searchPhrases: 1, semanticQueries: 1, optionalTerms: 0 } as const
const FOCUSED_QUERY_LIMITS = { searchPhrases: 4, semanticQueries: 2, optionalTerms: 4 } as const

/**
 * 丢弃「与 query 本身等价」「彼此等价」「只剩宽泛词」的改写，
 * 再按 query 宽窄决定每类扩展各留几条。
 */
export function sanitizeAnalysisExpansions(
  analysis: KnowledgeQueryAnalysis | null,
  normalizedQuery: string
): KnowledgeQueryAnalysis | null {
  if (!analysis) {
    return null
  }

  const limits = isBroadQuery(analysis, normalizedQuery) ? BROAD_QUERY_LIMITS : FOCUSED_QUERY_LIMITS

  return {
    ...analysis,
    searchPhrases: sanitizeExpansionList(analysis.searchPhrases, normalizedQuery, limits.searchPhrases),
    semanticQueries: sanitizeExpansionList(analysis.semanticQueries, normalizedQuery, limits.semanticQueries),
    optionalTerms: sanitizeExpansionList(analysis.optionalTerms, normalizedQuery, limits.optionalTerms)
  }
}

/** 没有结构化线索、没有数字、也不要求精确或流程时，视为宽泛问题。 */
function isBroadQuery(analysis: KnowledgeQueryAnalysis, normalizedQuery: string): boolean {
  return (
    extractStructuredHints(normalizedQuery).length === 0 &&
    !/\d/.test(normalizedQuery) &&
    !analysis.needsExactMatch &&
    !analysis.needsProcedure &&
    analysis.task !== 'comparison' &&
    analysis.task !== 'summary' &&
    analysis.intent !== 'precise' &&
    analysis.intent !== 'constrained'
  )
}

function sanitizeExpansionList(values: string[], normalizedQuery: string, limit: number): string[] {
  if (limit === 0) {
    return []
  }

  const queryKey = buildMeaningfulExpansionKey(normalizedQuery)
  const acceptedKeys = new Set<string>()
  const result: string[] = []

  for (const value of values) {
    const candidate = normalizeQueryText(value)
    const candidateKey = buildMeaningfulExpansionKey(candidate)
    if (!candidate || !candidateKey || candidateKey === queryKey || acceptedKeys.has(candidateKey)) {
      continue
    }

    acceptedKeys.add(candidateKey)
    result.push(candidate)
    if (result.length >= limit) {
      break
    }
  }

  return result
}

// ===== 4. 约束词与排除词 =====

export type KnowledgeQueryConstraintTerms = {
  required: string[]
  optional: string[]
}

/** 约束按操作符落到「必须命中」与「最好命中」两个桶里，各留 8 条。 */
export function buildConstraintTerms(analysis: KnowledgeQueryAnalysis | null): KnowledgeQueryConstraintTerms {
  if (!analysis) {
    return { required: [], optional: [] }
  }

  const required: string[] = []
  const optional: string[] = []

  for (const constraint of analysis.constraints) {
    collectConstraintTerm(constraint, required, optional)
  }

  return {
    required: uniqueStrings(required).slice(0, 8),
    optional: uniqueStrings(optional).slice(0, 8)
  }
}

function collectConstraintTerm(
  constraint: KnowledgeQueryConstraint,
  required: string[],
  optional: string[]
): void {
  switch (constraint.operator) {
    case 'must_equal':
    case 'must_contain':
      required.push(constraint.value)
      return
    case 'should_contain':
      optional.push(constraint.value)
  }
}

export function buildExcludedTerms(analysis: KnowledgeQueryAnalysis | null): string[] {
  if (!analysis) {
    return []
  }

  return uniqueStrings(analysis.excludedTerms).slice(0, 6)
}
