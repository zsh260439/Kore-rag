/**
 * 负责：交给 Agent 的候选集——锚点优先、上下文补全次之、按文档均衡取配额。
 * 不负责：兄弟片段的加载（IO 在 context.stage）与补证据流程本身（见 expansion.stage）。
 * 被谁调用：knowledge-retrieval.context.stage。
 *
 * 文件名为 candidate-pool：架构守门测试（MODE-004）禁止 modules 下任何 import 路径含 agent，
 * 算法与函数名逐字保持基准（buildAgentCandidatePool / buildAgentCandidateHits 不变）。
 */

import type { KnowledgeSearchHit } from '../contracts.js'

import { uniqueTrimmedStrings } from '../internal/dedupe.js'
import type { KnowledgeQueryPlan } from '../query-understanding/knowledge-query-plan.types.js'
import { candidateToSearchHit, dedupeAgentHits } from './knowledge-retrieval.candidates.js'
import { markEvidenceExpansionHit } from './knowledge-retrieval.evidence-score.js'
import type { RetrievalExecutionResult } from './knowledge-retrieval.run.types.js'
import { hitMatchesScopeObject } from './knowledge-retrieval.scope-match.js'

// ===== 1. 预算常量 =====

const AGENT_CANDIDATE_LIMIT = 20
const AGENT_ANCHOR_LIMIT = 8
/** 最多取几个锚点文档去补兄弟片段。 */
const AGENT_ANCHOR_DOCUMENT_LIMIT = 8
/** 单个文档最多占几条候选：20 条分给 3 个文档时，一个文档不该独占四分之一以上。 */
const AGENT_DOCUMENT_QUOTA = 5
const AGENT_CONTEXT_EXPANSION_LIMIT = 4
const AGENT_LOW_SCORE_RATIO = 0.15

type AgentCandidate = {
  hit: KnowledgeSearchHit
  index: number
  quality: number
  isAnchor: boolean
  isContextExpansion: boolean
}

// ===== 2. 候选构造 =====

/** 先按锚点文档补齐兄弟片段，再收敛成 Agent 候选集；兄弟片段的 IO 由调用方注入。 */
export async function buildAgentCandidatePool(input: {
  result: RetrievalExecutionResult
  plan: KnowledgeQueryPlan
  loadSiblings: (documentId: string, excludedChunkIds: Set<string>) => Promise<KnowledgeSearchHit[]>
}): Promise<KnowledgeSearchHit[]> {
  const anchorDocumentIds = uniqueTrimmedStrings(input.result.hits.map((hit) => hit.documentId))
    .slice(0, AGENT_ANCHOR_DOCUMENT_LIMIT)
  const excludedChunkIds = new Set(input.result.hits.map((hit) => hit.chunkId))
  const siblingHits: KnowledgeSearchHit[] = []
  for (const documentId of anchorDocumentIds) {
    siblingHits.push(...await input.loadSiblings(documentId, excludedChunkIds))
  }

  return buildAgentCandidateHits(input.result, input.plan, siblingHits)
}

/** 候选 = 本轮命中 + 两路召回候选 + 同文档兄弟片段，再按质量与文档预算收敛。 */
export function buildAgentCandidateHits(
  result: RetrievalExecutionResult,
  plan: KnowledgeQueryPlan,
  siblingHits: KnowledgeSearchHit[] = []
): KnowledgeSearchHit[] {
  const finalHitIds = new Set(result.hits.map((hit) => hit.chunkId))
  const scopeValues = plan.scope.objects.map((object) => object.value)
  const allHits = dedupeAgentHits([
    ...result.hits,
    ...result.bm25Candidates.map(candidateToSearchHit),
    ...result.vectorCandidates.map(candidateToSearchHit),
    ...siblingHits.map(markEvidenceExpansionHit)
  ])
  const quality = resolveAgentCandidateQuality(allHits)
  const strongestQuality = Math.max(...quality.values(), 0)
  const candidates = allHits
    .map((hit, index) => ({
      hit,
      index,
      quality: quality.get(hit.chunkId) ?? 0,
      isAnchor:
        finalHitIds.has(hit.chunkId) ||
        scopeValues.some((scopeValue) => hitMatchesScopeObject(hit, scopeValue)),
      isContextExpansion: hit.scoreDetail?.matchedBy.includes('context_expansion') === true
    }))
    .filter((candidate) =>
      candidate.isAnchor ||
      candidate.isContextExpansion ||
      strongestQuality === 0 ||
      candidate.quality >= strongestQuality * AGENT_LOW_SCORE_RATIO
    )
    .sort(compareAgentCandidates)

  const anchors = candidates
    .filter((candidate) => candidate.isAnchor && !candidate.isContextExpansion)
    .slice(0, AGENT_ANCHOR_LIMIT)
  const selectedIds = new Set(anchors.map((candidate) => candidate.hit.chunkId))
  const contextExpansions = candidates
    .filter((candidate) => candidate.isContextExpansion && !selectedIds.has(candidate.hit.chunkId))
    .slice(0, Math.min(AGENT_CONTEXT_EXPANSION_LIMIT, AGENT_CANDIDATE_LIMIT - anchors.length))
  for (const candidate of contextExpansions) {
    selectedIds.add(candidate.hit.chunkId)
  }

  const ordinaryCandidates = candidates.filter((candidate) =>
    !candidate.isContextExpansion && !selectedIds.has(candidate.hit.chunkId)
  )
  const balancedCandidates = selectDocumentBalancedAgentCandidates(
    ordinaryCandidates,
    AGENT_CANDIDATE_LIMIT - anchors.length - contextExpansions.length
  )

  return [...anchors, ...balancedCandidates, ...contextExpansions]
    .map((candidate) => candidate.hit)
    .slice(0, AGENT_CANDIDATE_LIMIT)
}

// ===== 3. 质量与配额 =====

/** 质量分取各通道归一化分与总分折算后的最大值，缺分数的通道不计入。 */
function resolveAgentCandidateQuality(hits: KnowledgeSearchHit[]): Map<string, number> {
  const maxBm25 = Math.max(...hits.map((hit) => hit.scoreDetail?.bm25Score ?? 0), 0)
  const maxVector = Math.max(...hits.map((hit) => hit.scoreDetail?.vectorScore ?? 0), 0)
  const maxCe = Math.max(...hits.map((hit) => hit.scoreDetail?.ceScore ?? 0), 0)
  const maxEvidence = Math.max(...hits.map((hit) => hit.scoreDetail?.evidenceScore ?? 0), 0)

  return new Map(hits.map((hit) => {
    const detail = hit.scoreDetail
    const score = Math.max(
      hit.score > 1 ? hit.score / 100 : 0,
      normalizeAgentScore(detail?.bm25Score, maxBm25),
      normalizeAgentScore(detail?.vectorScore, maxVector),
      normalizeAgentScore(detail?.ceScore, maxCe),
      normalizeAgentScore(detail?.evidenceScore, maxEvidence)
    )
    return [hit.chunkId, score]
  }))
}

function normalizeAgentScore(value: number | null | undefined, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) && max > 0
    ? Math.min(Math.max(value / max, 0), 1)
    : 0
}

function compareAgentCandidates(left: AgentCandidate, right: AgentCandidate): number {
  return right.quality - left.quality || left.index - right.index
}

/** 按文档轮转取候选，避免单个高分公司占满 Agent 预算。 */
function selectDocumentBalancedAgentCandidates(
  candidates: AgentCandidate[],
  limit: number
): AgentCandidate[] {
  if (limit <= 0) {
    return []
  }

  const byDocument = new Map<string, AgentCandidate[]>()
  for (const candidate of candidates) {
    const group = byDocument.get(candidate.hit.documentId) ?? []
    group.push(candidate)
    byDocument.set(candidate.hit.documentId, group)
  }

  const groups = [...byDocument.values()].sort((left, right) => compareAgentCandidates(left[0], right[0]))
  const selected: AgentCandidate[] = []
  let round = 0
  while (selected.length < limit) {
    let selectedInRound = false
    for (const group of groups) {
      if (selected.length >= limit || round >= group.length || round >= AGENT_DOCUMENT_QUOTA) {
        continue
      }
      selected.push(group[round])
      selectedInRound = true
    }
    if (!selectedInRound) {
      break
    }
    round += 1
  }

  return selected
}
