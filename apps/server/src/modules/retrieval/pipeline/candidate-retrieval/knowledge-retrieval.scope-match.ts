/**
 * 负责：query 与 chunk 的确定性文本匹配——scope 对象命中、结构化编号冲突、重排信号计算。
 * 不负责：覆盖率统计与门禁判定（见 knowledge-retrieval.coverage）。
 * 被谁调用：knowledge-retrieval.rerank / scope-selection / coverage / context-select。
 */

import type { KnowledgeSearchHit } from '../contracts.js'

import { normalizeQueryText, stripExtension } from '../internal/text.js'
import { escapeRegex } from '../internal/escape.js'

// ===== 1. 精确词匹配 =====

/** 这里既支持整词匹配，也兼容带连接符的结构化 token。 */
export function containsExactTerm(haystack: string, needle: string): boolean {
  if (!haystack || !needle) {
    return false
  }

  if (haystack.includes(needle)) {
    return true
  }

  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(needle)}([^a-z0-9]|$)`, 'i')
  return pattern.test(haystack)
}

/** 把命中片段拼成一份可搜索文本：文档名 + 标题 + 章节路径 + 正文。 */
function buildHitSearchText(hit: KnowledgeSearchHit): string {
  return [
    hit.documentName,
    hit.primaryTitle ?? '',
    hit.sectionPath ?? '',
    hit.content
  ].join(' ')
}

export function hitMatchesScopeObject(hit: KnowledgeSearchHit, scopeObject: string): boolean {
  const normalizedObject = normalizeQueryText(scopeObject, { lower: true })
  if (!normalizedObject) {
    return false
  }

  return containsExactTerm(
    normalizeQueryText(buildHitSearchText(hit), { lower: true }),
    normalizedObject
  )
}

// ===== 2. scope 集合筛选 =====

export function collectCoveredScopeObjects(
  hits: KnowledgeSearchHit[],
  scopeObjects: string[]
): Set<string> {
  const covered = new Set<string>()
  for (const hit of hits) {
    for (const object of scopeObjects) {
      if (hitMatchesScopeObject(hit, object)) {
        covered.add(normalizeQueryText(object, { lower: true }))
      }
    }
  }
  return covered
}

export function filterHitsForScope(
  hits: KnowledgeSearchHit[],
  scopeObjects: string[]
): KnowledgeSearchHit[] {
  if (scopeObjects.length === 0) {
    return hits
  }

  return hits.filter((hit) =>
    scopeObjects.some((object) => hitMatchesScopeObject(hit, object))
  )
}

// ===== 3. 结构化编号 =====

const STRUCTURED_IDENTIFIER_TERM_PATTERN =
  /\b(?:[a-z0-9]+(?:[-_./:][a-z0-9]+)+|[a-z]{1,8}[-_]?\d{2,})\b/gi

export function isStructuredIdentifierTerm(value: string): boolean {
  return /[a-z]/i.test(value) && /\d/.test(value)
}

/** 取编号的「族」：`DOC-12-A` → `doc-12`；`SQL2201` → `sql`。 */
export function buildIdentifierFamilyKey(value: string): string {
  const lastSeparatorIndex = Math.max(
    value.lastIndexOf('-'),
    value.lastIndexOf('_'),
    value.lastIndexOf('.'),
    value.lastIndexOf('/'),
    value.lastIndexOf(':')
  )

  if (lastSeparatorIndex > 0) {
    return value.slice(0, lastSeparatorIndex)
  }

  const compactMatch = value.match(/^([a-z]+)(\d{2,})$/i)
  if (compactMatch) {
    return compactMatch[1].toLowerCase()
  }

  return ''
}

function extractStructuredIdentifierTerms(value: string): string[] {
  const matches = value.match(STRUCTURED_IDENTIFIER_TERM_PATTERN) ?? []
  return [...new Set(matches.map((item) => item.trim()).filter(Boolean))]
}

export function splitScopeTerms(scopeTerms: string[]): {
  structured: string[]
  structuredSet: Set<string>
} {
  const structured = scopeTerms
    .map((term) => normalizeQueryText(term, { lower: true }))
    .filter((term) => term && isStructuredIdentifierTerm(term))

  return {
    structured,
    structuredSet: new Set(structured)
  }
}

/** 同族不同号属于典型误召回：命中里出现兄弟编号但没出现目标编号时记一次冲突。 */
export function countSiblingIdentifierConflicts(
  normalizedDocumentName: string,
  normalizedText: string,
  structuredScopeTerms: string[]
): number {
  if (structuredScopeTerms.length === 0) {
    return 0
  }

  // 文档名几乎都带扩展名（MD-ENE-01.md）：不先剥掉，「编号族」会算成 md-ene-01，
  // 兄弟编号（MD-ENE-02）就永远认不出来，干扰抑制直接失效。
  const documentIdentifiers = extractStructuredIdentifierTerms(stripExtension(normalizedDocumentName))
  const textIdentifiers = extractStructuredIdentifierTerms(normalizedText)
  let conflicts = 0

  for (const term of structuredScopeTerms) {
    if (containsExactTerm(normalizedText, term)) {
      continue
    }

    const familyKey = buildIdentifierFamilyKey(term)
    if (!familyKey) {
      continue
    }

    const isSibling = (candidate: string): boolean =>
      candidate !== term && buildIdentifierFamilyKey(candidate) === familyKey
    if (documentIdentifiers.some(isSibling)) {
      conflicts += 1
      continue
    }

    if (textIdentifiers.some(isSibling)) {
      conflicts += 1
    }
  }

  return conflicts
}

// ===== 4. 重排信号 =====

/** 重排用的确定性信号；数值越大越该前置。 */
export type KnowledgeHitSignal = {
  structuredFullCoverage: number
  structuredTermMatches: number
  structuredDocumentNameMatches: number
  siblingIdentifierConflicts: number
  fullCoverage: number
  termMatches: number
  documentNameMatches: number
  excludedMatches: number
}

function countExcludedMatches(normalizedText: string, excludedTerms: string[]): number {
  let excludedMatches = 0
  for (const term of excludedTerms) {
    const normalizedTerm = normalizeQueryText(term, { lower: true })
    if (normalizedTerm && containsExactTerm(normalizedText, normalizedTerm)) {
      excludedMatches += 1
    }
  }
  return excludedMatches
}

function countScopeTermMatches(input: {
  normalizedDocumentName: string
  normalizedContent: string
  scopeTerms: string[]
  structuredSet: Set<string>
}): {
  termMatches: number
  documentNameMatches: number
  structuredTermMatches: number
  structuredDocumentNameMatches: number
} {
  let termMatches = 0
  let documentNameMatches = 0
  let structuredTermMatches = 0
  let structuredDocumentNameMatches = 0

  for (const term of input.scopeTerms) {
    const normalizedTerm = normalizeQueryText(term, { lower: true })
    if (!normalizedTerm) {
      continue
    }

    const isStructuredTerm = input.structuredSet.has(normalizedTerm)

    if (containsExactTerm(input.normalizedDocumentName, normalizedTerm)) {
      documentNameMatches += 1
      termMatches += 1
      if (isStructuredTerm) {
        structuredDocumentNameMatches += 1
        structuredTermMatches += 1
      }
      continue
    }

    if (containsExactTerm(input.normalizedContent, normalizedTerm)) {
      termMatches += 1
      if (isStructuredTerm) {
        structuredTermMatches += 1
      }
    }
  }

  return { termMatches, documentNameMatches, structuredTermMatches, structuredDocumentNameMatches }
}

export function computeHitSignal(
  hit: KnowledgeSearchHit,
  scopeTerms: string[],
  excludedTerms: string[]
): KnowledgeHitSignal {
  const normalizedDocumentName = normalizeQueryText(hit.documentName, { lower: true })
  const normalizedContent = normalizeQueryText(hit.content, { lower: true })
  const normalizedText = `${normalizedDocumentName} ${normalizedContent}`
  const excludedMatches = countExcludedMatches(normalizedText, excludedTerms)

  if (scopeTerms.length === 0) {
    return {
      structuredFullCoverage: 0,
      structuredTermMatches: 0,
      structuredDocumentNameMatches: 0,
      siblingIdentifierConflicts: 0,
      fullCoverage: 0,
      termMatches: 0,
      documentNameMatches: 0,
      excludedMatches
    }
  }

  const scopeTermGroups = splitScopeTerms(scopeTerms)
  const matches = countScopeTermMatches({
    normalizedDocumentName,
    normalizedContent,
    scopeTerms,
    structuredSet: scopeTermGroups.structuredSet
  })
  const structuredScopeCount = scopeTermGroups.structured.length

  return {
    structuredFullCoverage:
      structuredScopeCount > 0 && matches.structuredTermMatches === structuredScopeCount ? 1 : 0,
    structuredTermMatches: matches.structuredTermMatches,
    structuredDocumentNameMatches: matches.structuredDocumentNameMatches,
    siblingIdentifierConflicts: countSiblingIdentifierConflicts(
      normalizedDocumentName,
      normalizedText,
      scopeTermGroups.structured
    ),
    fullCoverage: matches.termMatches === scopeTerms.length ? 1 : 0,
    termMatches: matches.termMatches,
    documentNameMatches: matches.documentNameMatches,
    excludedMatches
  }
}
