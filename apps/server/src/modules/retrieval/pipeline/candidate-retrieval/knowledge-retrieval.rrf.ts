/**
 * 负责：二段 RRF——把多个查询域的召回结果按排名倒数融合成一个有序列表。
 * 不负责：域构造（见 knowledge-retrieval.query-domain）与后续重排（见 knowledge-retrieval.rerank）。
 * 被谁调用：knowledge-retrieval.execution.stage。
 */

import type { KnowledgeSearchHit } from '../contracts.js'

import { uniqueTrimmedStrings } from '../internal/dedupe.js'
import {
  maxNullableNumber,
  maxOptionalNumber,
  mergeMatchedBy
} from './knowledge-retrieval.candidates.js'

// ===== 1. 常量与类型 =====

const QUERY_LEVEL_RRF_K = 60

export type QueryLevelRrfGroup = {
  label: string
  hits: KnowledgeSearchHit[]
}

type QueryLevelMergedHit = KnowledgeSearchHit & {
  queryLevelScore: number
  queryLevelMatches: string[]
}

// ===== 2. 融合 =====

export function mergeQueryLevelRrf(
  groups: QueryLevelRrfGroup[],
  limit: number,
  rrfK = QUERY_LEVEL_RRF_K
): KnowledgeSearchHit[] {
  const merged = new Map<string, QueryLevelMergedHit>()
  const effectiveRrfK = Number.isFinite(rrfK) && rrfK > 0 ? rrfK : QUERY_LEVEL_RRF_K

  for (const group of groups.filter((item) => item.hits.length > 0)) {
    group.hits.forEach((hit, index) => {
      const rrfScore = 1 / (effectiveRrfK + index + 1)
      const current = merged.get(hit.chunkId)
      if (!current) {
        merged.set(hit.chunkId, createMergedHit(hit, group.label, rrfScore))
        return
      }

      current.queryLevelScore += rrfScore
      current.queryLevelMatches.push(group.label)
      current.score = Math.max(current.score, hit.score)
      current.scoreDetail = mergeScoreDetail(current.scoreDetail, hit.scoreDetail)
    })
  }

  return projectMergedHits(merged, limit)
}

function createMergedHit(
  hit: KnowledgeSearchHit,
  label: string,
  rrfScore: number
): QueryLevelMergedHit {
  return {
    ...hit,
    queryLevelScore: rrfScore,
    queryLevelMatches: [label],
    scoreDetail: {
      matchedBy: [...(hit.scoreDetail?.matchedBy ?? [])],
      bm25Score: hit.scoreDetail?.bm25Score ?? null,
      vectorScore: hit.scoreDetail?.vectorScore ?? null,
      fusedScore: hit.scoreDetail?.fusedScore ?? 0,
      ceScore: hit.scoreDetail?.ceScore,
      evidenceScore: hit.scoreDetail?.evidenceScore,
      matchedEvidenceTerms: hit.scoreDetail?.matchedEvidenceTerms,
      matchedNumericTerms: hit.scoreDetail?.matchedNumericTerms,
      documentRole: hit.scoreDetail?.documentRole
    }
  }
}

/** 按 RRF 分归一化到 0-100，并保留原始 RRF 分在 fusedScore 里便于排查。 */
function projectMergedHits(
  merged: Map<string, QueryLevelMergedHit>,
  limit: number
): KnowledgeSearchHit[] {
  const maxScore = Math.max(...[...merged.values()].map((hit) => hit.queryLevelScore), 0)

  return [...merged.values()]
    .sort((left, right) =>
      right.queryLevelScore - left.queryLevelScore ||
      right.queryLevelMatches.length - left.queryLevelMatches.length ||
      right.score - left.score
    )
    .slice(0, limit)
    .map((hit) => {
      const { queryLevelScore, queryLevelMatches, ...rest } = hit
      const scoreDetail = rest.scoreDetail ?? {
        matchedBy: [],
        bm25Score: null,
        vectorScore: null,
        fusedScore: 0
      }
      return {
        ...rest,
        score: maxScore > 0 ? Number(((queryLevelScore / maxScore) * 100).toFixed(2)) : rest.score,
        scoreDetail: {
          ...scoreDetail,
          fusedScore: Number(queryLevelScore.toFixed(8))
        }
      }
    })
}

// ===== 3. 分数明细合并 =====

function mergeScoreDetail(
  current: KnowledgeSearchHit['scoreDetail'],
  next: KnowledgeSearchHit['scoreDetail']
): NonNullable<KnowledgeSearchHit['scoreDetail']> {
  return {
    matchedBy: mergeMatchedBy(current?.matchedBy ?? [], next?.matchedBy ?? []),
    bm25Score: maxNullableNumber(current?.bm25Score, next?.bm25Score),
    vectorScore: maxNullableNumber(current?.vectorScore, next?.vectorScore),
    fusedScore: Math.max(current?.fusedScore ?? 0, next?.fusedScore ?? 0),
    ceScore: maxOptionalNumber(current?.ceScore, next?.ceScore),
    evidenceScore: maxOptionalNumber(current?.evidenceScore, next?.evidenceScore),
    matchedEvidenceTerms: uniqueTrimmedStrings([
      ...(current?.matchedEvidenceTerms ?? []),
      ...(next?.matchedEvidenceTerms ?? [])
    ]),
    matchedNumericTerms: uniqueTrimmedStrings([
      ...(current?.matchedNumericTerms ?? []),
      ...(next?.matchedNumericTerms ?? [])
    ]),
    documentRole: current?.documentRole ?? next?.documentRole
  }
}
