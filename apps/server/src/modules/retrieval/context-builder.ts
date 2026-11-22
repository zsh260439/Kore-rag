import type { Candidate, EvidenceBuildOptions, EvidenceBundle } from './retrieval.types.js'

interface SelectState {
  selected: Candidate[]
  chunkIds: Set<string>
  contents: Set<string>
  chars: number
}

/**
 * 证据选段：先按文档分散取种子（避免同一文档占满上下文），
 * 再补同文档片段，最后按重排顺序兜底；同内容只保留一条。
 *
 * 阈值口径：只作用于向量相似度（唯一确定落在 0~1 的通道分）。
 * 纯 BM25 候选没有相似度，不参与阈值淘汰，只受 topK / 上下文预算约束。
 */
export function buildEvidence(candidates: Candidate[], options: EvidenceBuildOptions): EvidenceBundle {
  const flagged = candidates.map((candidate) => flagThreshold(candidate, options.lowScoreThreshold))
  const eligible = flagged.filter((candidate) => candidate.drop === null)
  const selected = selectDiverse(eligible, options.topK, options.targetChars)
  const keptIds = new Set(selected.map((candidate) => candidate.chunkId))

  let droppedByBudget = 0
  const finalCandidates = flagged.map((candidate) => {
    if (candidate.drop === 'low_score') return candidate
    if (keptIds.has(candidate.chunkId)) return { ...candidate, kept: true }
    droppedByBudget += 1
    return { ...candidate, kept: false, drop: 'budget' as const }
  })

  const kept = finalCandidates.filter((candidate) => candidate.kept)

  return {
    candidates: finalCandidates,
    items: kept.map((candidate, index) => ({
      evidenceId: `ev-${index + 1}`,
      citationIndex: index + 1,
      candidate
    })),
    keptCount: kept.length,
    chars: kept.reduce((total, candidate) => total + candidate.content.length, 0),
    droppedByThreshold: flagged.filter((candidate) => candidate.drop === 'low_score').length,
    droppedByBudget
  }
}

function flagThreshold(candidate: Candidate, threshold: number | null): Candidate {
  if (threshold === null || candidate.vectorScore === null) {
    return { ...candidate, kept: false, drop: null }
  }

  return candidate.vectorScore < threshold
    ? { ...candidate, kept: false, drop: 'low_score' }
    : { ...candidate, kept: false, drop: null }
}

function selectDiverse(candidates: Candidate[], topK: number, targetChars: number): Candidate[] {
  const state: SelectState = { selected: [], chunkIds: new Set(), contents: new Set(), chars: 0 }
  const firstByDocument = new Map<string, Candidate>()
  for (const candidate of candidates) {
    if (!firstByDocument.has(candidate.documentId)) {
      firstByDocument.set(candidate.documentId, candidate)
    }
  }

  for (const candidate of [...firstByDocument.values()].slice(0, 3)) {
    addCandidate(state, candidate, topK, targetChars)
  }

  for (const candidate of candidates) {
    if (state.selected.length >= topK) break
    addCandidate(state, candidate, topK, targetChars)
  }

  return state.selected
}

function addCandidate(state: SelectState, candidate: Candidate, topK: number, targetChars: number): void {
  if (state.selected.length >= topK) return
  if (state.chunkIds.has(candidate.chunkId)) return

  const contentKey = candidate.content.replace(/\s+/g, '').toLowerCase()
  if (state.contents.has(contentKey)) return

  // 预算判定按“加入后是否超限”：已选内容非空时，超限候选整体跳过，避免单个长片段冲破预算。
  if (state.chars > 0 && state.chars + candidate.content.length > targetChars) return

  state.selected.push(candidate)
  state.chunkIds.add(candidate.chunkId)
  state.contents.add(contentKey)
  state.chars += candidate.content.length
}
