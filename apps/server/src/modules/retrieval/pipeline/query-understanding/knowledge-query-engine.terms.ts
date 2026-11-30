/**
 * 负责：查询理解用到的正则与词表（纯数据），以及「按词表抽取 / 判定」的纯函数。
 * 不负责：意图判定、计划合成、检索提示（分别见 .rules / .analysis / .plan / .hints）。
 * 被谁调用：knowledge-query-engine.service.ts 及其拆分模块 .analysis / .rules。
 */

import { uniqueStrings } from '../internal/dedupe.js'
import { escapeRegex } from '../internal/escape.js'
import { compactWhitespace, toNfkc } from '../internal/text.js'

// ===== 1. 结构化片段 =====

/** 编号 / 文件名 / 版本号这类可当作用域对象的片段：`PDF-ENE-01`、`cache_breakdown.md`、`v2.3`。 */
export const STRUCTURED_HINT_PATTERN =
  /\b(?:[a-z0-9]+(?:[-_./:][a-z0-9]+)+|[a-z]{1,12}[-_]?\d{2,})\b/gi

// ===== 2. 任务词 =====

/** 只描述「要做什么」、不指向具体对象的词，不能当作用域对象。 */
export const TASK_ONLY_TERM_PATTERN = /^(?:共性|共同点|相同点|差异|区别|对比|比较|综合分析|分析)$/i

// ===== 3. 宽泛扩展词 =====

/** 语义扩展里没有信息量的填充词：命中即认为该改写与 query 同义。 */
export const GENERIC_EXPANSION_TERMS = [
  '有关内容',
  '相关内容',
  '相关信息',
  '相关资料',
  '相关文档',
  '有关',
  '相关',
  '内容',
  '信息',
  '资料',
  '文档',
  '数据库',
  'database',
  'databases',
  'content',
  'information',
  'info',
  'related',
  'documents',
  'document',
  'data',
  'details',
  'overview',
  'summary',
  'about',
  'query',
  'search',
  'lookup'
]

/** 长词优先，避免「相关内容」被「相关」先吃掉。 */
export const GENERIC_EXPANSION_PATTERN = new RegExp(
  [...GENERIC_EXPANSION_TERMS]
    .sort((left, right) => right.length - left.length)
    .map(escapeRegex)
    .join('|'),
  'giu'
)

// ===== 4. 抽取与判定 =====

/** 抽出 query / 提示词里的结构化片段，大小写不敏感去重。 */
export function extractStructuredHints(value: string): string[] {
  return uniqueStrings(value.match(STRUCTURED_HINT_PATTERN) ?? [])
}

export function isTaskOnlyTerm(value: string): boolean {
  return TASK_ONLY_TERM_PATTERN.test(value.trim())
}

/** 同时含字母与数字：说明是编号而不是自然词，可被更长的同族编号吸收。 */
export function isStructuredExactTerm(value: string): boolean {
  return /[a-z]/i.test(value) && /\d/.test(value)
}

/**
 * 扩展词的比对键：抹掉宽泛词与标点后的小写形态。
 * 键相同即「这两条扩展说的是同一件事」，空串表示该扩展没有信息量。
 */
export function buildMeaningfulExpansionKey(value: string): string {
  return compactWhitespace(
    toNfkc(value)
      .replace(GENERIC_EXPANSION_PATTERN, ' ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
  ).toLowerCase()
}
