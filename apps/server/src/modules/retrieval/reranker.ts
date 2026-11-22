import type { Candidate } from './retrieval.types.js'

export interface RerankOptions {
  structuredTerms: string[]
  excludedTerms: string[]
  ceScores: Map<string, number> | null
}

// RED STUB：不排序，原样返回。
export function rerankCandidates(candidates: Candidate[], _options: RerankOptions): Candidate[] {
  return candidates
}
