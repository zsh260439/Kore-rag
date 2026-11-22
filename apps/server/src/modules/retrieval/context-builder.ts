import type { Candidate, EvidenceBuildOptions, EvidenceBundle } from './retrieval.types.js'

// RED STUB：不选段，返回空证据包。
export function buildEvidence(_candidates: Candidate[], _options: EvidenceBuildOptions): EvidenceBundle {
  return { items: [], keptCount: 0, chars: 0, droppedByThreshold: 0, droppedByBudget: 0 }
}
