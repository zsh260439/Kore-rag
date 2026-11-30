/**
 * 负责：证据打分与覆盖率——单个 chunk 的加权分、多 chunk 合并后的覆盖率，以及覆盖分母口径。
 * 不负责：术语怎么匹配（见 .matching）、计划怎么生成（见 .plan）、门禁状态（见 .gate）。
 * 被谁调用：主文件 re-export 后由 knowledge-retrieval.service.ts 调用。
 */

import { lowerSingleLine } from '../internal/text.js'

import { matchFieldSlots, matchTerms } from './knowledge-evidence-planner.matching.js'
import { inferDocumentRole } from './knowledge-evidence-planner.terms.js'
import type { KnowledgeEvidenceScore } from './knowledge-evidence-planner.types.js'

import type { KnowledgeSearchHit } from '../contracts.js'

import type { KnowledgeQueryEvidencePlan } from '../query-understanding/knowledge-query-plan.types.js'

// ===== 1. 权重 =====

const IDENTIFIER_WEIGHT = 35
const NUMERIC_TERM_WEIGHT = 25
const FIELD_SLOT_WEIGHT = 25
const EVIDENCE_TERM_WEIGHT = 15
const TITLE_WEIGHT = 10
const ROLE_WEIGHT = 10

/** 证据词只取前 8 个进分母，避免长尾扩展词稀释覆盖。 */
const EVIDENCE_TERM_CAP = 8

/**
 * 语义覆盖兜底的向量分门槛。向量相似度 >= 此值，说明该 chunk 与问题语义强相关，
 * 措辞差异导致的「槽位词面不命中」应视为语义已覆盖。
 * 取值偏保守（0.7），交由评测集回归校准。
 */
const SEMANTIC_FIELD_VECTOR_FLOOR = 0.7

// ===== 2. 匹配口径结构 =====

/** 一个计划下的命中集合：单 chunk 打分与多 chunk 合 coverage 都用这一种形状。 */
type CoverageInput = {
  plan: KnowledgeQueryEvidencePlan
  matchedIdentifiers: string[]
  matchedNumericTerms: string[]
  matchedFieldSlots: string[]
  matchedEvidenceTerms: string[]
}

// ===== 3. 单 chunk 打分 =====

/** 单个搜索命中对计划的匹配情况；文档名/标题/正文拼成一个整体文本参与匹配。 */
export function computeKnowledgeEvidenceScore(
  hit: Pick<KnowledgeSearchHit, 'documentName' | 'content' | 'sectionPath' | 'primaryTitle'>,
  plan: KnowledgeQueryEvidencePlan
): KnowledgeEvidenceScore {
  const documentName = lowerSingleLine(hit.documentName)
  const titleText = lowerSingleLine(`${hit.primaryTitle ?? ''} ${hit.sectionPath ?? ''}`)
  const content = lowerSingleLine(hit.content)
  const fullText = `${documentName} ${titleText} ${content}`
  const documentRole = inferDocumentRole(hit.documentName, hit.primaryTitle, hit.sectionPath, hit.content)
  const matchedIdentifiers = matchTerms(fullText, plan.identifiers)
  const matchedNumericTerms = matchTerms(fullText, plan.numericTerms)
  const matchedFieldSlots = matchFieldSlots(fullText, plan.fieldSlots)
  const matchedEvidenceTerms = matchTerms(fullText, plan.evidenceTerms)
  const rawScore =
    ratio(matchedIdentifiers.length, plan.identifiers.length) * IDENTIFIER_WEIGHT +
    ratio(matchedNumericTerms.length, plan.numericTerms.length) * NUMERIC_TERM_WEIGHT +
    ratio(matchedFieldSlots.length, plan.fieldSlots.length) * FIELD_SLOT_WEIGHT +
    ratio(matchedEvidenceTerms.length, Math.min(plan.evidenceTerms.length, EVIDENCE_TERM_CAP)) *
      EVIDENCE_TERM_WEIGHT +
    computeTitleScore(titleText, plan) * TITLE_WEIGHT +
    computeRoleScore(documentRole, plan) * ROLE_WEIGHT

  return {
    score: Number(rawScore.toFixed(4)),
    coverage: computeCoverageFromMatches({
      plan,
      matchedIdentifiers,
      matchedNumericTerms,
      matchedFieldSlots,
      matchedEvidenceTerms
    }),
    matchedIdentifiers,
    matchedNumericTerms,
    matchedFieldSlots,
    matchedEvidenceTerms,
    documentRole
  }
}

// ===== 4. 覆盖率 =====

/** 多 chunk 合并后的覆盖率：同一槽位被任意一个 chunk 覆盖即算覆盖。 */
export function computeKnowledgeEvidenceCoverage(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryEvidencePlan
): number {
  return computeCoverageFromMatches({ plan, ...collectMatched(hits, plan) })
}

/** 把多个 chunk 的命中集合合并去重，保持首次出现顺序。 */
function collectMatched(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryEvidencePlan
): Omit<CoverageInput, 'plan'> {
  const identifiers = new Set<string>()
  const numericTerms = new Set<string>()
  const evidenceTerms = new Set<string>()
  const fieldSlots = new Set<string>()

  for (const hit of hits) {
    const score = computeKnowledgeEvidenceScore(hit, plan)
    for (const term of score.matchedIdentifiers) {
      identifiers.add(term)
    }
    for (const term of score.matchedNumericTerms) {
      numericTerms.add(term)
    }
    for (const slot of score.matchedFieldSlots) {
      fieldSlots.add(slot)
    }
    for (const term of score.matchedEvidenceTerms) {
      evidenceTerms.add(term)
    }
  }

  /* 语义覆盖兜底：槽位词面没命中、但存在向量高分命中的 chunk 时，
     说明「标签 + 值」这对内容其实就在该 chunk 里，只是措辞不同（如语料写
     「5 分钟」，槽位词「首次响应时限」被拆开）。此时按语义命中补计，避免
     factCoverage 虚低 → 门禁误判 degraded → 触发一轮无谓的补证。 */
  const semanticFieldSlots = collectSemanticFieldSlots(hits, plan, fieldSlots)
  for (const slot of semanticFieldSlots) {
    fieldSlots.add(slot)
  }

  return {
    matchedIdentifiers: Array.from(identifiers),
    matchedNumericTerms: Array.from(numericTerms),
    matchedFieldSlots: Array.from(fieldSlots),
    matchedEvidenceTerms: Array.from(evidenceTerms)
  }
}

/**
 * 向量高分的 chunk 视为语义覆盖了某个字段槽位。
 * 判定口径：该 chunk 由向量通道命中（vectorScore 非空）且相似度 >= 阈值，
 * 才补计「尚未词面命中」的槽位——词面已命中的不重复补。
 */
function collectSemanticFieldSlots(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryEvidencePlan,
  alreadyMatched: Set<string>
): string[] {
  if (plan.fieldSlots.length === 0) {
    return []
  }

  const uncoveredSlots = plan.fieldSlots.filter((slot) => !alreadyMatched.has(slot))
  if (uncoveredSlots.length === 0) {
    return []
  }

  const semanticHitExists = hits.some((hit) => {
    const vectorScore = hit.scoreDetail?.vectorScore
    return vectorScore !== null && vectorScore !== undefined && vectorScore >= SEMANTIC_FIELD_VECTOR_FLOOR
  })
  return semanticHitExists ? uncoveredSlots : []
}

// ===== 5. 覆盖分母口径 =====

/**
 * 覆盖率 = 命中数 / 需求数。
 * 没有硬证据需求（编号/数字/字段槽位全空）时，证据词作为软信号进分母；
 * 一旦有硬需求，证据词就不进分母，避免「提到扩展词就给覆盖打折」。
 */
function computeCoverageFromMatches(input: CoverageInput): number {
  const requiredCount =
    input.plan.identifiers.length +
    input.plan.numericTerms.length +
    input.plan.fieldSlots.length
  const requiredEvidenceTermCount =
    requiredCount === 0 ? Math.min(input.plan.evidenceTerms.length, EVIDENCE_TERM_CAP) : 0

  if (requiredCount === 0 && requiredEvidenceTermCount === 0) {
    return 1
  }

  const matchedCount =
    input.matchedIdentifiers.length +
    input.matchedNumericTerms.length +
    input.matchedFieldSlots.length +
    (requiredEvidenceTermCount > 0
      ? Math.min(input.matchedEvidenceTerms.length, requiredEvidenceTermCount)
      : 0)
  const totalRequired = requiredCount + requiredEvidenceTermCount

  return Number(Math.min(matchedCount / totalRequired, 1).toFixed(4))
}

// ===== 6. 标题与角色加分 =====

/** 标题里出现编号或证据词，说明这条 chunk 更可能正对问题。 */
function computeTitleScore(titleText: string, plan: KnowledgeQueryEvidencePlan): number {
  const titleMatches = [
    ...matchTerms(titleText, plan.identifiers),
    ...matchTerms(titleText, plan.evidenceTerms)
  ]
  return titleMatches.length > 0 ? 1 : 0
}

/** 需要参考文档时，reference / policy 角色加分；其他角色不加。 */
function computeRoleScore(documentRole: string, plan: KnowledgeQueryEvidencePlan): number {
  if (!plan.needsReference) {
    return 0
  }

  return documentRole === 'reference' || documentRole === 'policy' ? 1 : 0
}

// ===== 7. 小工具 =====

/** 比例，封顶 1；分母 <= 0 时给 0（计划里本来就没有这类需求，不该算加分）。 */
function ratio(value: number, total: number): number {
  if (total <= 0) {
    return 0
  }

  return Math.min(value / total, 1)
}
