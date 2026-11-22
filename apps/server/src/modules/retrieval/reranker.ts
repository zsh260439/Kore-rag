import type { Candidate, HitSignal } from './retrieval.types.js'
import { computeHitSignal } from './evidence-policy.js'

export interface RerankOptions {
  structuredTerms: string[]
  excludedTerms: string[]
  ceScores: Map<string, number> | null
}

interface ScoredCandidate {
  candidate: Candidate
  signal: HitSignal
}

/**
 * 确定性重排：CE 分存在时由模型分主导；否则按结构化编号覆盖、同族冲突、排除词、
 * 文档名/正文覆盖依次比较，最后才回到融合分。任何一层都不做“无依据硬过滤”。
 */
export function rerankCandidates(candidates: Candidate[], options: RerankOptions): Candidate[] {
  return candidates
    .map((candidate) => scoreCandidate(candidate, options))
    .sort(compareScored)
    .map((scored) => scored.candidate)
}

function scoreCandidate(candidate: Candidate, options: RerankOptions): ScoredCandidate {
  const signal = computeHitSignal(candidate, options.structuredTerms, options.excludedTerms)
  const ceScore = options.ceScores?.get(candidate.chunkId) ?? candidate.ceScore

  return {
    signal,
    candidate: {
      ...candidate,
      ceScore,
      evidenceScore: signal.termMatches + signal.documentNameMatches
    }
  }
}

function compareScored(left: ScoredCandidate, right: ScoredCandidate): number {
  const leftCe = left.candidate.ceScore
  const rightCe = right.candidate.ceScore
  if (leftCe !== null && rightCe !== null && leftCe !== rightCe) {
    return rightCe - leftCe
  }

  return (
    right.signal.structuredFullCoverage - left.signal.structuredFullCoverage ||
    left.signal.siblingIdentifierConflicts - right.signal.siblingIdentifierConflicts ||
    right.signal.fullCoverage - left.signal.fullCoverage ||
    left.signal.excludedMatches - right.signal.excludedMatches ||
    right.signal.documentNameMatches - left.signal.documentNameMatches ||
    right.signal.termMatches - left.signal.termMatches ||
    right.candidate.evidenceScore - left.candidate.evidenceScore ||
    right.candidate.rrfScore - left.candidate.rrfScore ||
    (right.candidate.bm25Score ?? 0) - (left.candidate.bm25Score ?? 0) ||
    left.candidate.chunkId.localeCompare(right.candidate.chunkId)
  )
}
