/**
 * 负责：召回候选（KnowledgeRetrievalCandidate）与 SearchHit 之间的互转、去重合并，以及库内 metadata 的取值归一。
 * 不负责：打分与排序（融合排序在 knowledge-hybrid-ranker，确定性重排在 knowledge-retrieval.rerank）。
 * 被谁调用：knowledge-retrieval.rrf / reference-recall.stage / recall.stage / candidate-pool。
 */

import type { KnowledgeRetrievalSource, KnowledgeSearchHit } from '../contracts.js'

import type { KnowledgeRetrievalCandidate } from './knowledge-retrieval.types.js'

// ===== 1. 候选 → 命中 =====

export function candidateToSearchHit(candidate: KnowledgeRetrievalCandidate): KnowledgeSearchHit {
  return {
    chunkId: candidate.chunkId,
    documentId: candidate.documentId,
    documentName: candidate.documentName,
    sequence: candidate.sequence,
    sectionPath: candidate.sectionPath,
    primaryTitle: candidate.primaryTitle,
    content: candidate.content,
    score: 1,
    scoreDetail: {
      matchedBy: candidate.matchedBy,
      bm25Score: candidate.bm25Score,
      vectorScore: candidate.vectorScore,
      fusedScore: 0
    }
  }
}

// ===== 2. 候选合并 =====

/** 按 chunkId 合并多路召回的同一片段：分数取最大值，排名取最小值。 */
export function dedupeCandidates(
  candidates: KnowledgeRetrievalCandidate[]
): KnowledgeRetrievalCandidate[] {
  const merged = new Map<string, KnowledgeRetrievalCandidate>()
  for (const candidate of candidates) {
    const current = merged.get(candidate.chunkId)
    if (!current) {
      merged.set(candidate.chunkId, {
        ...candidate,
        matchedBy: [...candidate.matchedBy]
      })
      continue
    }

    merged.set(candidate.chunkId, {
      ...current,
      bm25Score: maxNullableNumber(current.bm25Score, candidate.bm25Score),
      vectorScore: maxNullableNumber(current.vectorScore, candidate.vectorScore),
      bm25Rank: minNullableNumber(current.bm25Rank, candidate.bm25Rank),
      vectorRank: minNullableNumber(current.vectorRank, candidate.vectorRank),
      matchedBy: mergeMatchedBy(current.matchedBy, candidate.matchedBy)
    })
  }

  return [...merged.values()]
}

/** 按 chunkId 保留首次出现的命中，用于 Agent 候选拼接。 */
export function dedupeAgentHits(hits: KnowledgeSearchHit[]): KnowledgeSearchHit[] {
  const merged = new Map<string, KnowledgeSearchHit>()
  for (const hit of hits) {
    if (!merged.has(hit.chunkId)) {
      merged.set(hit.chunkId, hit)
    }
  }
  return Array.from(merged.values())
}

export function mergeMatchedBy(
  current: KnowledgeRetrievalSource[],
  next: KnowledgeRetrievalSource[]
): KnowledgeRetrievalSource[] {
  return [...new Set([...current, ...next])]
}

// ===== 3. 数值归一 =====

export function maxNullableNumber(
  left: number | null | undefined,
  right: number | null | undefined
): number | null {
  if (left === null || left === undefined) {
    return right ?? null
  }

  if (right === null || right === undefined) {
    return left
  }

  return Math.max(left, right)
}

export function maxOptionalNumber(
  left: number | undefined,
  right: number | undefined
): number | undefined {
  if (left === undefined) {
    return right
  }

  if (right === undefined) {
    return left
  }

  return Math.max(left, right)
}

export function minNullableNumber(
  left: number | null,
  right: number | null
): number | null {
  if (left === null) {
    return right
  }

  if (right === null) {
    return left
  }

  return Math.min(left, right)
}

// ===== 4. 库内 metadata 取值 =====

/** pg 返回的 numeric 可能是字符串，这里统一成数字或 null。 */
export function normalizeMetadataNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }

  return null
}

/** metadata 里的单值或数组统一成字符串；数组按层级拍平后用 ` / ` 连接。 */
export function normalizeMetadataString(value: unknown): string | null {
  if (typeof value === 'string') {
    return value
  }

  if (Array.isArray(value)) {
    const flattened = value.flat(Infinity).filter((item) => typeof item === 'string')
    return flattened.length > 0 ? flattened.join(' / ') : null
  }

  return null
}
