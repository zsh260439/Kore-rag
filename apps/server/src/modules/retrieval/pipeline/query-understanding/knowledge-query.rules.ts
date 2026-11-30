/**
 * 负责：查询与门禁共用的判定规则——必填校验、topK 归一、直答 / 降级 / 混合回答的取舍条件。
 * 不负责：检索、生成、模型调用。
 * 被谁调用：knowledge-query.service、knowledge-query-engine.*、evidence-gating 多处。
 *
 * 适配说明：基准依赖 Nest `BadRequestException`、`KnowledgeAgentTrace` 系列与 `KnowledgeQaDeltaEvent`。
 * 当前项目没有这些契约，且按约束不得改 share-type，这里只保留纯规则部分：
 * `requireQuery` 抛普通 Error（文案不变）；`buildWebRetrievalDebug` 依赖的 Agent/Web 分支
 * 属未批准能力，不在本次移植范围（见偏离清单）。
 */

import { buildCompleteDeterministicFieldAnswer } from '../answer-generation/knowledge-qa-answer-validation.js'
import { compactKey } from '../internal/text.js'
import type { KnowledgeSearchHit } from '../contracts.js'

/**
 * 本文件消费的 debug 字段（基准 KnowledgeSearchDebugInfo 的子集）。
 * 仅用于确定性直答判定与 scope 过滤，字段名与语义保持不变。
 */
export type KnowledgeQueryDebugInfo = {
  evidenceGateStatus?: 'pass' | 'degraded' | 'blocked'
  ragAnswerMode?: string
  ragUserIntent?: string
  evidenceFieldSlots?: string[]
  retrievalScopeObjects?: Array<{ value: string }>
}

export function requireQuery(value: string): string {
  const query = value.trim()
  if (!query) {
    throw new Error('query cannot be empty')
  }
  return query
}

export function normalizeTopK(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(Math.max(Math.floor(value), 1), 50)
    : fallback
}

export function shouldAllowMixedKnowledgeAnswer(query: string): boolean {
  return /(?:结合|整合|综合).{0,12}(?:本地|知识库|rag).{0,20}(?:通用|常识|general)|(?:本地|知识库|rag).{0,20}(?:和|与|加上).{0,8}(?:通用|常识|general)/i
    .test(query)
}

export function buildDeterministicAnswerIfComplete(
  query: string,
  sources: KnowledgeSearchHit[],
  debug: KnowledgeQueryDebugInfo | null
): string {
  if (
    debug?.evidenceGateStatus !== 'pass' ||
    debug.ragAnswerMode !== 'rag' ||
    debug.ragUserIntent !== 'fact_lookup'
  ) {
    return ''
  }

  const fieldSlots = debug.evidenceFieldSlots ?? []
  if (fieldSlots.length === 0) {
    return ''
  }

  const scopedSources = filterSourcesByScope(sources, debug.retrievalScopeObjects?.map((item) => item.value) ?? [])
  return buildCompleteDeterministicFieldAnswer(query, scopedSources, fieldSlots)?.answer ?? ''
}

export function filterSourcesByScope(
  sources: KnowledgeSearchHit[],
  scopeObjects: string[]
): KnowledgeSearchHit[] {
  const normalizedScopes = scopeObjects.map(normalizeScopeText).filter((item) => item.length >= 3)
  if (normalizedScopes.length === 0) {
    return sources
  }

  const scopedSources = sources.filter((source) => {
    const searchable = normalizeScopeText([
      source.documentName,
      source.primaryTitle,
      source.sectionPath,
      source.content
    ].filter(Boolean).join(' '))
    return normalizedScopes.some((scope) => searchable.includes(scope))
  })

  return scopedSources.length > 0 ? scopedSources : sources
}

export function normalizeScopeText(value: string): string {
  return compactKey(value)
}

/** 字段名直接来自当轮 query 分析，因此不需要任何「槽位 id → 中文标签」映射表。 */
export function buildMissingFieldAnswer(fieldSlots: string[]): string {
  return fieldSlots
    .map((field) => `${field}：未检索到`)
    .join('\n')
}

export function buildMissingRequestedFieldAnswer(requestedFields: string[]): string {
  return requestedFields.map((field) => `${field}：未检索到该字段`).join('\n')
}
