/**
 * 负责：答案完整性判定——请求字段是否被覆盖、缺口值提取、确定性字段直答与更完整答案择选。
 * 不负责：槽位解析与正文抽值（在 knowledge-qa.field-slots）、调模型、拼提示词、检索。
 * 被谁调用：knowledge-qa.answer-repair、knowledge-query.rules、测试。
 */

import { compactKey } from '../internal/text.js'
import type { KnowledgeSearchHit } from '../contracts.js'
import type { KnowledgeEvidenceFact } from '../evidence-gating/knowledge-evidence-fact-extractor.js'

import {
  extractRequestedEvidenceValues,
  getRequestedSlotLabel,
  orderSlotsByQuery,
  resolveRequestedSlots
} from './knowledge-qa.field-slots.js'
import type { RequestedEvidenceValue } from './knowledge-qa.field-slots.js'

// 测试经由此文件访问槽位兜底解析，保持旧导入路径不破。
export { __testResolveRequestedSlots } from './knowledge-qa.field-slots.js'

export type DeterministicFieldAnswer = {
  answer: string
  values: RequestedEvidenceValue[]
}

const FACT_CHECK_LIMIT = 12

/**
 * 混合作答词表（窄表）：命中就放弃确定性字段表——宁可多花一次 LLM，也不能把开放部分丢掉。
 * 词加多了会让「请说明」「总结一下」这类字段题失去 0 token 直答。
 *
 * 历史上这里还有第二张「宽表」服务门禁放行方向；门禁改为非阻断后宽表已无消费方，已删除。
 * ISSUE-11 的教训保留：只保留方向单一的一张表，不要再合并两个相反方向的词表。
 */
const MIXED_FIELD_ANSWER_PATTERN =
  /(?:描述|共性|共同点|差异|对比|比较|怎么办|如何|为什么|原因|方案|流程|步骤|策略|处理方式|方式|summary|summarize|compare|why|how|procedure|strategy)/i

/** 字段题里夹带描述/对比/流程诉求 → 字段表顶不住，必须走 LLM 作答 */
export function isMixedFieldQuestion(query: string): boolean {
  return MIXED_FIELD_ANSWER_PATTERN.test(query)
}

export function hasPotentialKnowledgeAnswerGap(
  query: string,
  answer: string,
  facts: KnowledgeEvidenceFact[]
): boolean {
  return getPotentialMissingEvidenceValues(query, answer, facts).length > 0
}

export function getPotentialMissingEvidenceValues(
  query: string,
  answer: string,
  facts: KnowledgeEvidenceFact[]
): string[] {
  const normalizedQuery = normalize(query)
  const normalizedAnswer = normalize(answer)
  const values = new Set<string>()

  for (const fact of facts.slice(0, FACT_CHECK_LIMIT)) {
    const queryOverlap = fact.matchedTerms.filter((term) => {
      const normalizedTerm = normalize(term)
      return normalizedTerm.length >= 2 && normalizedQuery.includes(normalizedTerm)
    }).length

    if (queryOverlap < 2) {
      continue
    }

    for (const value of fact.exactValues) {
      const normalizedValue = normalize(value)
      if (
        normalizedValue.length >= 2 &&
        !normalizedQuery.includes(normalizedValue) &&
        !normalizedAnswer.includes(normalizedValue)
      ) {
        values.add(value)
      }
    }
  }

  return [...values]
}

export function getMissingRequestedEvidenceValues(
  query: string,
  answer: string,
  hits: KnowledgeSearchHit[],
  fieldSlots: string[] = []
): RequestedEvidenceValue[] {
  const normalizedAnswer = normalize(answer)
  return getRequestedEvidenceValues(query, hits, fieldSlots)
    .filter((item) => !normalizedAnswer.includes(normalize(item.value)))
}

export function getRequestedEvidenceValues(
  query: string,
  hits: KnowledgeSearchHit[],
  fieldSlots: string[] = []
): RequestedEvidenceValue[] {
  // 外部（Intent Agent）给了槽位就以它为准；没给才回落到本地解析，
  // 因为联网分支与无 intent plan 的分支拿不到槽位，不能因此让确定性作答整体失效。
  const requestedSlots = fieldSlots.length > 0 ? fieldSlots : resolveRequestedSlots(query)
  if (requestedSlots.length === 0) {
    return []
  }

  return extractRequestedEvidenceValues(hits, requestedSlots)
}

export function scoreRequestedEvidenceCoverage(
  answer: string,
  query: string,
  hits: KnowledgeSearchHit[],
  fieldSlots: string[] = []
): number {
  const requestedSlots = fieldSlots.length > 0 ? fieldSlots : resolveRequestedSlots(query)
  if (requestedSlots.length === 0) {
    return 0
  }

  const normalizedAnswer = normalize(answer)
  return extractRequestedEvidenceValues(hits, requestedSlots)
    .filter((item) => normalizedAnswer.includes(normalize(item.value)))
    .length
}

export function buildCompleteDeterministicFieldAnswer(
  query: string,
  hits: KnowledgeSearchHit[],
  fieldSlots: string[] = []
): DeterministicFieldAnswer | null {
  // 混合问句（既要字段、又要描述/对比）不能用字段表顶替整段答案——
  // 字段表只覆盖被点名的槽位，开放部分会被静默丢掉，等于答非所问。
  if (isMixedFieldQuestion(query)) {
    return null
  }

  const slots = fieldSlots.length > 0 ? fieldSlots : resolveRequestedSlots(query)
  if (slots.length === 0) {
    return null
  }

  const requestedSlots = orderSlotsByQuery(
    slots,
    query
  )
  if (requestedSlots.length === 0) {
    return null
  }

  const values = extractRequestedEvidenceValues(hits, requestedSlots)
  const valueBySlot = new Map(values.map((item) => [item.slot, item.value]))
  const missingSlot = requestedSlots.some((slot) => !valueBySlot.has(slot))
  if (missingSlot) {
    return null
  }

  const lines = requestedSlots
    .map((slot) => {
      const label = getRequestedSlotLabel(slot)
      const value = valueBySlot.get(slot)
      return label && value ? `${label}：${value}` : ''
    })
    .filter(Boolean)

  return lines.length === requestedSlots.length
    ? {
        answer: lines.join('\n'),
        values
      }
    : null
}

export function selectMoreCompleteKnowledgeAnswer(
  original: string,
  edited: string,
  facts: KnowledgeEvidenceFact[]
): string {
  const originalScore = scoreAnswer(original, facts)
  const editedScore = scoreAnswer(edited, facts)
  if (originalScore > 0 && isMissingAnswer(edited)) {
    return original
  }

  return editedScore > originalScore ? edited : original
}

function scoreAnswer(answer: string, facts: KnowledgeEvidenceFact[]): number {
  const normalizedAnswer = normalize(answer)
  return facts
    .slice(0, FACT_CHECK_LIMIT)
    .flatMap((fact) => fact.exactValues)
    .filter((value) => normalizedAnswer.includes(normalize(value))).length
}

function normalize(value: string): string {
  return compactKey(value)
}

function isMissingAnswer(answer: string): boolean {
  return /(?:未在.*证据.*找到|未找到|找不到|没有找到|无法确定|无法确认|证据不足|不包含|没有提供|not found|not provided|cannot determine)/i
    .test(answer)
}
