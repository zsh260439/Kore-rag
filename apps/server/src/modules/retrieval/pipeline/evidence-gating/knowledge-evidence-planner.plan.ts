/**
 * 负责：把 query 分析结果编排成证据计划——要哪些编号/数字/字段/证据词、复杂度、topK、覆盖率门槛。
 * 不负责：命中判定与打分（见 .matching / .coverage）、门禁状态（见 .gate）、词表数据（见 .terms）。
 * 被谁调用：主文件 re-export 后由 knowledge-query-engine.service.ts 调用。
 *
 * 设计取舍：字段槽位直接沿用当轮 query 分析给出的 requestedFields（原样保留、只做去重与截断），
 * 不再把它映射到任何预置词表。映射一旦存在，就必须为每个业务域维护一份别名表，
 * 且认不出的字段会被静默丢弃——这是旧实现里「字段题恒 0 覆盖 → 门禁降级」的根因。
 */

import { lowerSingleLine } from '../internal/text.js'

import {
  REFERENCE_TRIGGER_PATTERN,
  isTaskOnlyEvidenceTerm,
  uniqueTerms
} from './knowledge-evidence-planner.terms.js'
import type { KnowledgeEvidencePlanInput } from './knowledge-evidence-planner.types.js'

import type {
  KnowledgeQueryAnalysis,
  KnowledgeQueryEvidencePlan
} from '../query-understanding/knowledge-query-plan.types.js'

// ===== 1. 上限常量 =====

const MAX_IDENTIFIERS = 8
const MAX_NUMERIC_TERMS = 8
const MAX_FIELD_SLOTS = 8
const MAX_EVIDENCE_TERMS = 24
const MAX_REFERENCE_TERMS = 8

/** 硬约束越高，证据词在复杂度判定里的权重上限。 */
const COMPLEXITY_TERM_WEIGHT = 8

// ===== 2. 对外入口 =====

/** 构建证据计划；不依赖任何业务域词表。 */
export function buildKnowledgeQueryEvidencePlan(
  input: KnowledgeEvidencePlanInput
): KnowledgeQueryEvidencePlan {
  const identifiers = collectIdentifiers(input.analysis, input.excludedTerms, input.scopeTerms)
  const identifierFragments = extractIdentifierFragments(identifiers)
  const numericTerms = collectNumericTerms(input.analysis, identifierFragments)
  const fieldSlots = collectRequestedFields(input.analysis)
  const evidenceTerms = collectEvidenceTerms({
    analysis: input.analysis,
    optionalTerms: input.optionalTerms,
    excludedTerms: input.excludedTerms,
    identifiers,
    identifierFragments,
    numericTerms
  })
  const referenceTerms = selectReferenceTerms(evidenceTerms)
  const requiredSignalCount =
    identifiers.length +
    numericTerms.length +
    fieldSlots.length +
    Math.min(evidenceTerms.length, COMPLEXITY_TERM_WEIGHT)
  // 点名了对象、也明确在要事实，却一个字段槽位/证据词都抽不出来——
  // 说明这题本地看不懂，不能假装「有编号就算充分」。
  const evidenceIncomplete = resolveEvidenceIncomplete({
    normalizedQuery: input.normalizedQuery,
    identifiers,
    numericTerms,
    fieldSlots,
    evidenceTerms
  })
  const needsReference = referenceTerms.length > 0
  const complexity = resolvePlanComplexity(needsReference, requiredSignalCount)
  const targetTopK = resolveEvidenceTargetTopK(input.requestedTopK, complexity)

  return {
    identifiers,
    numericTerms,
    fieldSlots,
    evidenceTerms,
    evidenceIncomplete,
    referenceTerms,
    complexity,
    needsReference,
    targetTopK,
    maxTopK: Math.min(targetTopK + 2, 10),
    requiredCoverage: complexity === 'single_fact' ? 0.9 : 0.94
  }
}

// ===== 3. 信号收集 =====

/**
 * 标识符：LLM 标成 identifier 的实体 + 作用域里已有的结构化对象，再剔除被否定的。
 * 只看 LLM 实体是不够的：分析关闭时 entities 为空，identifier 需求会整条消失，
 * 覆盖率分母随之归零，于是「命中正文任意一句」都算 100% 覆盖。
 */
function collectIdentifiers(
  analysis: KnowledgeQueryAnalysis | null,
  excludedTerms: string[],
  scopeTerms: string[]
): string[] {
  const entityValues = analysis?.entities
    .filter((entity) => entity.kind === 'identifier')
    .map((entity) => entity.canonicalForm) ?? []
  const scopeValues = scopeTerms.filter((term) => isStructuredIdentifier(term))

  return uniqueTerms([...entityValues, ...scopeValues])
    .filter((term) => !excludedTerms.some((excluded) => sameTerm(excluded, term)))
    .slice(0, MAX_IDENTIFIERS)
}

/** 结构化编号：同时含字母与数字（`MD-LOCK-033`），纯词或纯数字都不算。 */
function isStructuredIdentifier(value: string): boolean {
  return /[a-z]/i.test(value) && /\d/.test(value)
}

/** 数字与日期：跨过标识符碎片，避免把编号里的数字重复算成事实槽位。 */
function collectNumericTerms(
  analysis: KnowledgeQueryAnalysis | null,
  identifierFragments: Set<string>
): string[] {
  const values = analysis?.entities
    .filter((entity) => entity.kind === 'number' || entity.kind === 'date')
    .map((entity) => entity.canonicalForm) ?? []
  return uniqueTerms(values)
    .filter((term) => !identifierFragments.has(lowerSingleLine(term)))
    .slice(0, MAX_NUMERIC_TERMS)
}

/**
 * 请求字段：直接采用当轮分析给出的字段名，只去重与截断。
 * 不做「认不出的字段就丢掉」——丢掉会让覆盖分母变小、门禁虚高，正是旧实现的坑。
 */
function collectRequestedFields(analysis: KnowledgeQueryAnalysis | null): string[] {
  return uniqueTerms(analysis?.requestedFields ?? []).slice(0, MAX_FIELD_SLOTS)
}

/** LLM 词：必需词、可选词、检索短语与调用方补充词合并去重，再排除显式排除词。 */
function collectLlmTerms(
  analysis: KnowledgeQueryAnalysis | null,
  optionalTerms: string[],
  excludedTerms: string[]
): string[] {
  return uniqueTerms([
    ...(analysis?.requiredTerms ?? []),
    ...(analysis?.optionalTerms ?? []),
    ...(analysis?.searchPhrases ?? []),
    ...optionalTerms
  ]).filter((term) => !excludedTerms.some((excludedTerm) => sameTerm(excludedTerm, term)))
}

/** 证据词：从 LLM 词里剔掉编号、编号碎片、数字、请求字段自身、纯任务词。 */
function collectEvidenceTerms(input: {
  analysis: KnowledgeQueryAnalysis | null
  optionalTerms: string[]
  excludedTerms: string[]
  identifiers: string[]
  identifierFragments: Set<string>
  numericTerms: string[]
}): string[] {
  const llmTerms = collectLlmTerms(input.analysis, input.optionalTerms, input.excludedTerms)

  return uniqueTerms(
    llmTerms
      .filter((term) => !input.identifiers.some((identifier) => sameTerm(identifier, term)))
      .filter((term) => !input.identifierFragments.has(lowerSingleLine(term)))
      .filter((term) => !input.numericTerms.some((numericTerm) => sameTerm(numericTerm, term)))
      .filter((term) => !isTaskOnlyEvidenceTerm(term))
  ).slice(0, MAX_EVIDENCE_TERMS)
}

/** 明确在要事实的问法；没有这些词时，只点名对象不算「要事实」。 */
const FACT_REQUEST_PATTERN =
  /(?:哪些|哪一个|哪几个|什么|多少|几个|是多少|分别是|需要|列出|给出|告诉我|how many|what|which|list)/i

/**
 * 证据是否必然不完整：点了名、在要事实、但本地一个可锚定的需求都抽不出来。
 * 这不是"证据不够"，而是"不知道该找什么"——门禁应据此降级而不是放行。
 */
function resolveEvidenceIncomplete(input: {
  normalizedQuery: string
  identifiers: string[]
  numericTerms: string[]
  fieldSlots: string[]
  evidenceTerms: string[]
}): boolean {
  if (input.identifiers.length === 0) {
    return false
  }

  if (
    input.fieldSlots.length > 0 ||
    input.evidenceTerms.length > 0 ||
    input.numericTerms.length > 0
  ) {
    return false
  }

  return FACT_REQUEST_PATTERN.test(input.normalizedQuery)
}

/** 参考型证据词：命中参考触发词的证据词，单独给 gate 判断文档角色时用。 */
function selectReferenceTerms(evidenceTerms: string[]): string[] {
  return evidenceTerms
    .filter((term) => REFERENCE_TRIGGER_PATTERN.test(term))
    .slice(0, MAX_REFERENCE_TERMS)
}

// ===== 4. 复杂度与预算 =====

/** 复杂度：需要参考文档 > 高约束 > 多事实 > 单事实。 */
function resolvePlanComplexity(
  needsReference: boolean,
  requiredSignalCount: number
): KnowledgeQueryEvidencePlan['complexity'] {
  if (needsReference) {
    return 'reference_required'
  }
  if (requiredSignalCount >= 5) {
    return 'high_constraint'
  }
  return requiredSignalCount >= 3 ? 'multi_fact' : 'single_fact'
}

/** 目标 topK：复杂问题至少 6~8 条，保证多事实槽位有机会被同时覆盖。 */
function resolveEvidenceTargetTopK(
  requestedTopK: number,
  complexity: KnowledgeQueryEvidencePlan['complexity']
): number {
  const safeTopK = Math.min(Math.max(Math.floor(requestedTopK), 1), 10)

  switch (complexity) {
    case 'reference_required':
    case 'high_constraint':
      return Math.max(safeTopK, 8)
    case 'multi_fact':
      return Math.max(safeTopK, 6)
    case 'single_fact':
    default:
      return safeTopK
  }
}

// ===== 5. 小工具 =====

/** 术语等同判定：按 lowerSingleLine 归一后比较。 */
function sameTerm(left: string, right: string): boolean {
  return lowerSingleLine(left) === lowerSingleLine(right)
}

/** 标识符碎片：MD-QLT-01 → {md, qlt, 01}，用来把编号里的词从数字/证据词里剔掉。 */
function extractIdentifierFragments(identifiers: string[]): Set<string> {
  return new Set(
    identifiers.flatMap((identifier) =>
      lowerSingleLine(identifier)
        .split(/[-_./:]+/)
        .filter(Boolean)
    )
  )
}
