/**
 * 负责：上下文选段——先按文档分散选种子片段，再用同文档兄弟片段补未覆盖的证据。
 * 不负责：拉取兄弟片段（IO 在 context.stage），也不做门禁判定。
 * 被谁调用：knowledge-retrieval.context.stage。
 */

import type { KnowledgeSearchHit } from '../contracts.js'

import { uniqueTrimmedStrings } from '../internal/dedupe.js'
import { lowerSingleLine } from '../internal/text.js'
import { computeKnowledgeEvidenceScore } from '../evidence-gating/knowledge-evidence-planner.js'
import type { KnowledgeQueryPlan } from '../query-understanding/knowledge-query-plan.types.js'
import {
  collectCoveredEvidenceTerms,
  computeUncoveredEvidenceGain
} from './knowledge-retrieval.evidence-score.js'

// ===== 1. 多样性选段 =====

/**
 * 选段顺序：先每个种子文档取一条，再补齐种子文档的其余片段，最后按原顺序兜底。
 * 同内容片段只保留一条，避免上下文被重复文本占满。
 */
export function selectDiverseContextHits(
  hits: KnowledgeSearchHit[],
  limit: number,
  seedDocumentLimit = 3
): KnowledgeSearchHit[] {
  if (limit <= 0 || hits.length === 0) {
    return []
  }

  const seedDocumentIds = uniqueTrimmedStrings(hits.map((hit) => hit.documentId))
    .slice(0, seedDocumentLimit)
  const selected: KnowledgeSearchHit[] = []
  const selectedChunkIds = new Set<string>()
  const selectedContent = new Set<string>()

  const add = (hit: KnowledgeSearchHit): void => {
    if (selected.length >= limit || selectedChunkIds.has(hit.chunkId)) {
      return
    }

    const contentKey = lowerSingleLine(hit.content)
    if (selectedContent.has(contentKey)) {
      return
    }

    selected.push(hit)
    selectedChunkIds.add(hit.chunkId)
    selectedContent.add(contentKey)
  }

  for (const documentId of seedDocumentIds) {
    const firstHit = hits.find((hit) => hit.documentId === documentId)
    if (firstHit) {
      add(firstHit)
    }
  }

  for (const documentId of seedDocumentIds) {
    for (const hit of hits) {
      if (hit.documentId === documentId) {
        add(hit)
      }
    }
  }

  if (selected.length < limit) {
    for (const hit of hits) {
      add(hit)
      if (selected.length >= limit) {
        break
      }
    }
  }

  return selected
}

export function resolveContextSeedDocumentLimit(plan: KnowledgeQueryPlan): number {
  const isMultiAspectQuery =
    plan.executionProfile.userIntent === 'comparison' ||
    plan.evidencePlan.complexity === 'multi_fact' ||
    plan.evidencePlan.complexity === 'high_constraint'

  return isMultiAspectQuery ? 4 : 3
}

/** 总结/对比/开放探索类问题必须补齐任务上下文，不能只满足覆盖率就收手。 */
export function requiresCompleteTaskContext(plan: KnowledgeQueryPlan): boolean {
  return plan.executionProfile.userIntent === 'summary' ||
    plan.executionProfile.userIntent === 'comparison' ||
    plan.executionProfile.userIntent === 'open_exploration' ||
    plan.evidencePlan.complexity === 'multi_fact' ||
    plan.evidencePlan.complexity === 'high_constraint' ||
    /(?:存在|有没有|是否有|是否存在|定义了|包含)/u.test(plan.originalQuery)
}

// ===== 2. 兄弟片段挑选 =====

/** 优先补「还没覆盖到的证据」；挑中的片段会从候选池里移除，避免重复挑。 */
export function pickBestUncoveredEvidenceSibling(
  candidates: KnowledgeSearchHit[],
  selectedHits: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan
): KnowledgeSearchHit | null {
  const coveredTerms = collectCoveredEvidenceTerms(selectedHits, plan.evidencePlan)
  let bestIndex = -1
  let bestScore = 0

  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index]
    const evidence = computeKnowledgeEvidenceScore(candidate, plan.evidencePlan)
    const uncoveredGain = computeUncoveredEvidenceGain(evidence, coveredTerms)
    const totalScore = uncoveredGain > 0 ? uncoveredGain * 100 + evidence.score : 0

    if (totalScore > bestScore) {
      bestIndex = index
      bestScore = totalScore
    }
  }

  if (bestIndex < 0 || bestScore <= 0) {
    return null
  }

  const [bestCandidate] = candidates.splice(bestIndex, 1)
  return bestCandidate
}

/** 没有未覆盖证据时的兜底：按与原始 query 的词面重合度挑最相关的兄弟片段。 */
export function pickBestQueryRelevantSibling(
  candidates: KnowledgeSearchHit[],
  selectedHits: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan
): KnowledgeSearchHit | null {
  const selectedIds = new Set(selectedHits.map((hit) => hit.chunkId))
  const terms = [
    ...(plan.originalQuery.match(/[\u4e00-\u9fff]{2,}/g) ?? []),
    ...(plan.originalQuery.match(/\b[a-z][a-z0-9_-]{2,}\b/gi) ?? []),
    ...plan.scope.objects.map((object) => object.value)
  ]
  let bestIndex = -1
  let bestScore = 0

  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index]
    if (selectedIds.has(candidate.chunkId)) {
      continue
    }

    const searchable = lowerSingleLine([
      candidate.documentName,
      candidate.primaryTitle ?? '',
      candidate.sectionPath ?? '',
      candidate.content
    ].join(' '))
    const overlap = terms.filter((term) => searchable.includes(lowerSingleLine(term))).length
    if (overlap > bestScore) {
      bestIndex = index
      bestScore = overlap
    }
  }

  if (bestIndex < 0 || bestScore === 0) {
    return null
  }

  const [bestCandidate] = candidates.splice(bestIndex, 1)
  return bestCandidate
}
