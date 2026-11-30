/**
 * 负责：文本命中判定——术语是否出现在 chunk 里、字段标签后面是否真的跟着具体值。
 * 不负责：匹配结果的聚合与打分（见 .coverage）、计划里该有哪些词（见 .plan）。
 * 被谁调用：.coverage（打分与覆盖率）。
 *
 * 字段命中不再查业务词表：requestedFields 由当轮 query 分析给出，
 * 统一用 GENERIC_FIELD_VALUE_PATTERN 判断「标签 + 值」这一对是否成立。
 */

import { lowerSingleLine } from '../internal/text.js'

import { hasValuePatternNearAlias } from './knowledge-evidence-planner.signal.js'
import { GENERIC_FIELD_VALUE_PATTERN, uniqueTerms } from './knowledge-evidence-planner.terms.js'

/** 术语命中：字面包含即算命中（大小写与空白已归一）。 */
export function matchTerms(text: string, terms: string[]): string[] {
  return uniqueTerms(terms.filter((term) => text.includes(lowerSingleLine(term))))
}

/** 字段槽位命中：槽位名出现、且其后窗口内有一个具体值，才算拿到该字段。 */
export function matchFieldSlots(text: string, slots: string[]): string[] {
  return uniqueTerms(
    slots.filter((slot) => hasValuePatternNearAlias(text, [slot], GENERIC_FIELD_VALUE_PATTERN))
  )
}
