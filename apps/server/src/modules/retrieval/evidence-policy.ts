import type { GateResult } from '@kore/share-type'
import type { Candidate, EvidenceRequirement, HitSignal } from './retrieval.types.js'

/** RED STUB：信号全为 0。 */
export function computeHitSignal(
  _chunk: Pick<Candidate, 'documentName' | 'content'>,
  _structuredTerms: string[],
  _excludedTerms: string[]
): HitSignal {
  return {
    structuredFullCoverage: 0,
    structuredTermMatches: 0,
    siblingIdentifierConflicts: 0,
    fullCoverage: 0,
    termMatches: 0,
    documentNameMatches: 0,
    excludedMatches: 0
  }
}

/** RED STUB：不提取结构化编号。 */
export function extractStructuredTerms(_query: string): string[] {
  return []
}

/** RED STUB：永远是 pass。 */
export function evaluateGate(
  _candidates: Candidate[],
  _kept: Candidate[],
  _requirements: EvidenceRequirement[]
): GateResult {
  return {
    status: 'pass',
    coverage: null,
    scopeCoverage: null,
    factCoverage: null,
    matchedRequirementIds: [],
    missingRequirementIds: [],
    reasonCodes: []
  }
}
