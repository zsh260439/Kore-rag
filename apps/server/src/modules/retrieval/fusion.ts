import type { Candidate, ChannelResult, FusionConfig, FusionResult } from './retrieval.types.js'
import { cosineSimilarity } from './vector-search.js'

/**
 * 单次 RRF：`Σ weight / (k + rank)`，rank 从 1 开始。
 * 两路同一 chunk 合并为一条，保留各自原始分数与 matchedBy；duplicate 由合并差值得出。
 */
export function fuseChannels(channels: ChannelResult[], config: FusionConfig): FusionResult {
  const merged = new Map<string, Candidate>()
  let candidateCount = 0

  for (const channel of channels) {
    const weight = channel.channel === 'bm25' ? config.bm25Weight : config.vectorWeight

    channel.rows.forEach((row, index) => {
      candidateCount += 1
      const contribution = weight / (config.rrfK + index + 1)
      const vectorScore = row.vectorDistance === null ? null : cosineSimilarity(row.vectorDistance)
      const current = merged.get(row.chunkId)

      if (current === undefined) {
        merged.set(row.chunkId, {
          chunkId: row.chunkId,
          documentId: row.documentId,
          revisionId: row.revisionId,
          indexVersionId: row.indexVersionId,
          knowledgeBaseId: row.knowledgeBaseId,
          documentName: row.documentName,
          ext: row.ext,
          page: row.page,
          section: row.section,
          content: row.content,
          documentRole: row.documentRole,
          tags: row.tags,
          bm25Score: row.bm25Score,
          vectorScore,
          rrfScore: contribution,
          matchedBy: [channel.channel],
          ceScore: null,
          evidenceScore: 0,
          kept: false,
          drop: null
        })
        return
      }

      // 同 chunk 多通道命中：分数叠加，原始通道分取各自最大值，匹配来源去重。
      current.rrfScore += contribution
      if (!current.matchedBy.includes(channel.channel)) {
        current.matchedBy.push(channel.channel)
      }
      current.bm25Score = maxNullable(current.bm25Score, row.bm25Score)
      current.vectorScore = maxNullable(current.vectorScore, vectorScore)
    })
  }

  const candidates = [...merged.values()]
    .sort(compareFused)
    .slice(0, config.limit)
    .map((candidate) => ({ ...candidate, rrfScore: Number(candidate.rrfScore.toFixed(8)) }))

  return {
    candidates,
    candidateCount,
    recalled: merged.size,
    duplicate: candidateCount - merged.size
  }
}

function compareFused(left: Candidate, right: Candidate): number {
  return (
    right.rrfScore - left.rrfScore ||
    right.matchedBy.length - left.matchedBy.length ||
    (right.bm25Score ?? 0) - (left.bm25Score ?? 0) ||
    (right.vectorScore ?? 0) - (left.vectorScore ?? 0) ||
    left.chunkId.localeCompare(right.chunkId)
  )
}

function maxNullable(left: number | null, right: number | null): number | null {
  if (left === null) return right
  if (right === null) return left
  return Math.max(left, right)
}
