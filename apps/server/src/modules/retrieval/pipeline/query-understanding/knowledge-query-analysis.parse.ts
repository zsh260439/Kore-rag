/**
 * 负责：把模型返回的原始内容收敛成 KnowledgeQueryAnalysis——内容抽取、JSON 提取、
 *       字段级规范化（intent/task/entity/constraint/术语数组）与请求字段清洗。
 * 不负责：发起 LLM 请求、客户端构造与重试（在 knowledge-query-analysis.service）。
 * 被谁调用：knowledge-query-analysis.service.analyze 的响应处理段。
 */

import { compactKey } from '../internal/text.js'
import { dedupeByKey } from '../internal/dedupe.js'
import {
  extractJsonText,
  isJsonRecord,
  normalizeSingleLine,
  normalizeStringArray,
  safeJsonParse
} from '../internal/llm-json.js'
import type {
  KnowledgeQueryAnalysis,
  KnowledgeQueryConstraint,
  KnowledgeQueryConstraintOperator,
  KnowledgeQueryEntity,
  KnowledgeQueryEntityKind,
  KnowledgeQueryIntent,
  KnowledgeQueryTask
} from './knowledge-query-plan.types.js'

export function sanitizeRequestedFields(
  analysis: KnowledgeQueryAnalysis | null,
  normalizedQuery: string
): KnowledgeQueryAnalysis | null {
  if (!analysis) {
    return null
  }

  const queryKey = normalizeFieldText(normalizedQuery)
  const requestedFields = analysis.requestedFields
    .map((field) => field.replace(/[\r\n]+/g, ' ').trim())
    .filter((field) => {
      const key = normalizeFieldText(field)
      return key.length > 0 &&
        key.length <= 48 &&
        key !== queryKey &&
        !key.includes(queryKey) &&
        !/[。！？?!]/u.test(field)
    })

  return {
    ...analysis,
    requestedFields: [...new Set(requestedFields)].slice(0, 12)
  }
}

function normalizeFieldText(value: string): string {
  return compactKey(value)
}

export function parseAnalysisResult(content: string): KnowledgeQueryAnalysis | null {
  const jsonText = extractJsonText(content)
  if (!jsonText) {
    return null
  }

  const parsed = safeJsonParse(jsonText)
  if (!isJsonRecord(parsed)) {
    return null
  }

  const analysis: KnowledgeQueryAnalysis = {
    intent: normalizeIntent(parsed.intent),
    task: normalizeTask(parsed.task, parsed.intent, parsed.needsProcedure, parsed.needsExactMatch),
    requestedFields: normalizeStringArray(parsed.requestedFields, 12),
    intentReason: normalizeSingleLine(parsed.intentReason),
    needsExactMatch: normalizeBoolean(parsed.needsExactMatch, false),
    needsProcedure: normalizeBoolean(parsed.needsProcedure, false),
    searchPhrases: normalizeStringArray(parsed.searchPhrases, 6),
    semanticQueries: normalizeStringArray(parsed.semanticQueries, 4),
    requiredTerms: normalizeStringArray(parsed.requiredTerms, 8),
    optionalTerms: normalizeStringArray(parsed.optionalTerms, 8),
    excludedTerms: normalizeStringArray(parsed.excludedTerms, 6),
    entities: normalizeEntities(parsed.entities),
    constraints: normalizeConstraints(parsed.constraints)
  }

  if (
    !analysis.intentReason &&
    analysis.requestedFields.length === 0 &&
    analysis.searchPhrases.length === 0 &&
    analysis.semanticQueries.length === 0 &&
    analysis.requiredTerms.length === 0 &&
    analysis.optionalTerms.length === 0 &&
    analysis.excludedTerms.length === 0 &&
    analysis.entities.length === 0 &&
    analysis.constraints.length === 0
  ) {
    return null
  }

  return analysis
}

function normalizeIntent(value: unknown): KnowledgeQueryIntent {
  switch (value) {
    case 'precise':
    case 'constrained':
    case 'exploratory':
    case 'hybrid':
      return value
    default:
      return 'hybrid'
  }
}

function normalizeTask(
  value: unknown,
  intent: unknown,
  needsProcedure: unknown,
  needsExactMatch: unknown
): KnowledgeQueryTask {
  switch (value) {
    case 'fact_lookup':
    case 'comparison':
    case 'summary':
    case 'procedure':
    case 'boundary_decision':
    case 'open_exploration':
    case 'general':
      return value
    default:
      return inferTaskFromLegacyFields(intent, needsProcedure, needsExactMatch)
  }
}

function inferTaskFromLegacyFields(
  intent: unknown,
  needsProcedure: unknown,
  needsExactMatch: unknown
): KnowledgeQueryTask {
  if (normalizeBoolean(needsProcedure, false)) {
    return 'procedure'
  }

  if (normalizeBoolean(needsExactMatch, false) || intent === 'precise' || intent === 'constrained') {
    return 'fact_lookup'
  }

  if (intent === 'exploratory') {
    return 'open_exploration'
  }

  return 'general'
}

function normalizeEntities(value: unknown): KnowledgeQueryEntity[] {
  if (!Array.isArray(value)) {
    return []
  }

  const result: KnowledgeQueryEntity[] = []

  for (const item of value) {
    if (!isJsonRecord(item)) {
      continue
    }

    const surface = normalizeSingleLine(item.surface)
    const canonicalForm = normalizeSingleLine(item.canonicalForm)
    if (!surface && !canonicalForm) {
      continue
    }

    result.push({
      kind: normalizeEntityKind(item.kind),
      surface,
      canonicalForm: canonicalForm || surface
    })
  }

  return dedupeEntities(result).slice(0, 8)
}

function normalizeEntityKind(value: unknown): KnowledgeQueryEntityKind {
  switch (value) {
    case 'identifier':
    case 'number':
    case 'date':
    case 'term':
    case 'unknown':
      return value
    default:
      return 'unknown'
  }
}

function normalizeConstraints(value: unknown): KnowledgeQueryConstraint[] {
  if (!Array.isArray(value)) {
    return []
  }

  const result: KnowledgeQueryConstraint[] = []

  for (const item of value) {
    if (!isJsonRecord(item)) {
      continue
    }

    const constraintValue = normalizeSingleLine(item.value)
    if (!constraintValue) {
      continue
    }

    const operator = normalizeConstraintOperator(item.operator)
    if (!operator) {
      continue
    }

    result.push({
      operator,
      value: constraintValue
    })
  }

  return dedupeConstraints(result).slice(0, 8)
}

function normalizeConstraintOperator(value: unknown): KnowledgeQueryConstraintOperator | null {
  switch (value) {
    case 'must_equal':
    case 'must_contain':
    case 'should_contain':
      return value
    default:
      return null
  }
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') {
    return value
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (['true', '1', 'yes', 'on'].includes(normalized)) {
      return true
    }
    if (['false', '0', 'no', 'off'].includes(normalized)) {
      return false
    }
  }

  return fallback
}

const dedupeEntities = (values: KnowledgeQueryEntity[]): KnowledgeQueryEntity[] =>
  dedupeByKey(values, (item) => `${item.kind}:${item.canonicalForm.toLowerCase()}`)

const dedupeConstraints = (values: KnowledgeQueryConstraint[]): KnowledgeQueryConstraint[] =>
  dedupeByKey(values, (item) => `${item.operator}:${item.value.toLowerCase()}`)
