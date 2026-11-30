/**
 * 负责：紧凑编号（PDF-ENE-01 这类）的别名展开与识别——给 BM25/精确匹配补连写、分写变体。
 * 不负责：实体抽取本身（模型分析）与作用域判定。
 * 被谁调用：knowledge-query-rule-router、scope-match。
 */

import { uniqueStrings } from '../internal/dedupe.js'

const COMPACT_IDENTIFIER_PATTERN = /^[a-z]{2,12}\d{2,4}$/i

export function expandStructuredIdentifierAliases(values: string[]): string[] {
  return uniqueStrings(values.flatMap((value) => [value, ...buildCompactIdentifierAliases(value)]))
}

export function isCompactStructuredIdentifier(value: string): boolean {
  return COMPACT_IDENTIFIER_PATTERN.test(value.trim())
}

function buildCompactIdentifierAliases(value: string): string[] {
  const normalized = value.trim()
  if (!COMPACT_IDENTIFIER_PATTERN.test(normalized)) {
    return []
  }

  const match = normalized.match(/^([a-z]+)(\d{2,4})$/i)
  if (!match) {
    return []
  }

  const [, letters, digits] = match
  const aliases = [`${letters}-${digits}`]

  // 紧凑编号常见于用户省略分隔符，按前缀/基序号补几个通用候选。
  for (let splitIndex = 2; splitIndex <= 4; splitIndex += 1) {
    if (letters.length - splitIndex < 2) {
      continue
    }

    aliases.push(`${letters.slice(0, splitIndex)}-${letters.slice(splitIndex)}-${digits}`)
  }

  return aliases
}
