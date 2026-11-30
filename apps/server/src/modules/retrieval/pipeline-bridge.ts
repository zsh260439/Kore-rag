/**
 * 负责：把既有 `RetrievalPort`（PG 适配器 / fixture 适配器）接到迁移来的检索流水线上，
 *       并把流水线结果还原成对外契约 `RetrievalOutcome`。
 * 不负责：检索算法本身（全部在 pipeline/** 里），也不重新定义召回口径。
 * 被谁调用：retrieval.service。
 *
 * 分界（重要）：
 * - **取数**仍走 `RetrievalPort`。它的两条 SQL 带 `index_version_id` 与 `deleted_at IS NULL`，
 *   是 Console 与对话共用的版本口径；pipeline 自带的 SQL 只有 `revision_id = active_revision_id`，
 *   直接替换会丢掉 indexVersion 约束。
 * - **计划 / 融合 / 精排 / 选段 / 范围收敛**交给 pipeline。
 * - **漏斗统计与证据门禁**保持 `RetrievalOutcome` 契约不变：`candidateCount / recalled /
 *   duplicate / low_score / budget` 与 `gate.reasonCodes` 都是已发布字段，RunTrace 与回放依赖它们。
 */

import type { GateResult, RetrievalHit } from '@kore/share-type'

import type {
  Candidate,
  ChunkRow,
  EvidenceRequirement,
  RetrievalPort
} from './retrieval.types.js'
import { evaluateGate } from './evidence-policy.js'
import type { KnowledgeSearchHit } from './pipeline/contracts.js'
import { mergeKnowledgeRetrievalCandidates } from './pipeline/candidate-retrieval/knowledge-hybrid-ranker.js'
import { applyDeterministicRerank } from './pipeline/candidate-retrieval/knowledge-retrieval.rerank.js'
import { filterHitsForScope } from './pipeline/candidate-retrieval/knowledge-retrieval.scope-match.js'
import type { KnowledgeRetrievalCandidate } from './pipeline/candidate-retrieval/knowledge-retrieval.types.js'
import type { KnowledgeQueryPlan } from './pipeline/query-understanding/knowledge-query-plan.types.js'

// ===== 1. 行 → 流水线候选 =====

function toCandidate(
  row: ChunkRow,
  channel: 'bm25' | 'vector',
  rank: number
): KnowledgeRetrievalCandidate {
  return {
    chunkId: row.chunkId,
    documentId: row.documentId,
    documentName: row.documentName,
    content: row.content,
    sequence: row.sequence ?? null,
    sectionPath: row.section,
    primaryTitle: row.primaryTitle ?? null,
    bm25Score: channel === 'bm25' ? row.bm25Score : null,
    // 与 pipeline 的向量通道同一口径：余弦距离 → 相似度百分比（0~100）。
    // pipeline 的 SEMANTIC_FIELD_VECTOR_FLOOR 等阈值都按这个量纲写，不能在这里改成 0~1。
    vectorScore: channel === 'vector' && row.vectorDistance !== null
      ? Number(((1 - row.vectorDistance) * 100).toFixed(4))
      : null,
    bm25Rank: channel === 'bm25' ? rank : null,
    vectorRank: channel === 'vector' ? rank : null,
    matchedBy: [channel]
  }
}

/** 取数时登记完整行，供结果回填 revisionId / indexVersionId / ext / page。 */
export type RowRegistry = Map<string, ChunkRow>

export async function fetchChannels(input: {
  port: RetrievalPort
  search: { query: string; kbIds: string[]; documentIds: string[]; indexVersions: string[] }
  limit: number
  signal: AbortSignal
  rows: RowRegistry
}): Promise<{
  bm25Candidates: KnowledgeRetrievalCandidate[]
  vectorCandidates: KnowledgeRetrievalCandidate[]
}> {
  const search = { ...input.search, limit: input.limit }
  const [bm25Rows, vectorRows] = await Promise.all([
    input.port.bm25(search),
    input.port.vector(search)
  ])
  input.signal.throwIfAborted()

  for (const row of [...bm25Rows, ...vectorRows]) {
    if (!input.rows.has(row.chunkId)) {
      input.rows.set(row.chunkId, row)
    }
  }

  return {
    bm25Candidates: bm25Rows.map((row, index) => toCandidate(row, 'bm25', index + 1)),
    vectorCandidates: vectorRows.map((row, index) => toCandidate(row, 'vector', index + 1))
  }
}

// ===== 2. 流水线排序 =====

/**
 * 用 pipeline 的确定性重排 + 范围收敛决定证据顺序与范围。
 *
 * 只做「排序」与「范围收敛」两件事：
 * - 重排给每个命中补 evidenceScore / CE 分，并按结构化编号、scope 词、证据分依次排序；
 *   这解决了「同名章节跨文档混排、正确块被压到后面」的问题。
 * - `constrainFinalEvidenceToExplicitScope` 在显式单对象 scope 下剔除非 scope 片段。
 * 不在这里做阈值淘汰或字符预算——那两项属于 `RetrievalOutcome` 的已发布漏斗口径。
 */
export function rankByPipeline(input: {
  bm25Candidates: KnowledgeRetrievalCandidate[]
  vectorCandidates: KnowledgeRetrievalCandidate[]
  plan: KnowledgeQueryPlan
  /** 融合上限；调用方传两路条数之和，保证漏斗的 recalled 等于合并后唯一数。 */
  limit: number
}): {
  ordered: KnowledgeSearchHit[]
} {
  const merged = mergeKnowledgeRetrievalCandidates(
    input.bm25Candidates,
    input.vectorCandidates,
    input.limit,
    {
      bm25Weight: input.plan.retrieval.bm25Weight,
      vectorWeight: input.plan.retrieval.vectorWeight
    }
  )
  const reranked = applyDeterministicRerank(merged, input.plan, null)

  return { ordered: prioritizeExplicitScope(reranked, input.plan) }
}

/**
 * 显式单对象问题：把 scope 命中的片段提到前面，但**不丢弃** scope 外的片段。
 *
 * pipeline 的 `constrainFinalEvidenceToExplicitScope` 会真的剔除 scope 外命中，
 * 而 `RetrievalOutcome` 的 `recalled` 已发布定义为「融合后唯一 chunk 数」
 * （`06-指标口径与验收基线.md` §5.1）。直接复用会让 `recalled` 与 `duplicate`
 * 混入「scope 剔除量」，破坏 RunTrace 与回放口径。这里只改顺序，集合大小不变。
 */
function prioritizeExplicitScope(
  hits: KnowledgeSearchHit[],
  plan: KnowledgeQueryPlan
): KnowledgeSearchHit[] {
  if (
    plan.executionProfile.scopeMode !== 'explicit_single' ||
    plan.evidencePlan.needsReference ||
    hits.length === 0
  ) {
    return hits
  }

  const scopeObjects = plan.scope.objects.map((object) => object.value)
  const scoped = filterHitsForScope(hits, scopeObjects)
  if (scoped.length === 0 || scoped.length === hits.length) {
    return hits
  }

  const scopedIds = new Set(scoped.map((hit) => hit.chunkId))
  return [...scoped, ...hits.filter((hit) => !scopedIds.has(hit.chunkId))]
}

// ===== 3. 命中 → 对外契约 =====

/**
 * 流水线命中 → `Candidate`；`kept/drop` 由调用方按漏斗口径判定后传入。
 *
 * `row` 必填：命中的 chunkId 全部来自 `fetchChannels` 登记过的行，
 * 缺行说明取数与排序之间出现了不可能的空洞，必须立刻暴露，
 * 而不是回落成 `revisionId=''` 这类静默坏数据（引用定位会全部失效）。
 */
export function toOutcomeCandidate(input: {
  hit: KnowledgeSearchHit
  row: ChunkRow
  kept: boolean
  drop: Candidate['drop']
}): Candidate {
  const { hit, row } = input
  return {
    chunkId: hit.chunkId,
    documentId: hit.documentId,
    revisionId: row.revisionId,
    indexVersionId: row.indexVersionId,
    knowledgeBaseId: row.knowledgeBaseId,
    documentName: hit.documentName,
    ext: row.ext,
    page: row.page,
    section: hit.sectionPath ?? row.section,
    content: hit.content,
    documentRole: row.documentRole,
    tags: row.tags,
    bm25Score: hit.scoreDetail?.bm25Score ?? null,
    // pipeline 内部向量分是 0~100 的相似度百分比（`SEMANTIC_FIELD_VECTOR_FLOOR` 等阈值按它写），
    // 对外契约 `Candidate.vectorScore` / `RetrievalHit.vec` / `lowScoreThreshold` 仍是 0~1，在此折算一次。
    vectorScore: toSimilarityScale(hit.scoreDetail?.vectorScore),
    rrfScore: hit.scoreDetail?.fusedScore ?? hit.score,
    matchedBy: (hit.scoreDetail?.matchedBy ?? []).filter(
      (channel): channel is 'bm25' | 'vector' => channel === 'bm25' || channel === 'vector'
    ),
    ceScore: hit.scoreDetail?.ceScore ?? null,
    evidenceScore: hit.scoreDetail?.evidenceScore ?? hit.score,
    kept: input.kept,
    drop: input.drop
  }
}

function toSimilarityScale(vectorScore: number | undefined | null): number | null {
  return vectorScore === undefined || vectorScore === null
    ? null
    : Number((vectorScore / 100).toFixed(6))
}

export function toRetrievalHit(candidate: Candidate, n: number): RetrievalHit {
  return {
    n,
    chunkId: candidate.chunkId,
    documentId: candidate.documentId,
    revisionId: candidate.revisionId,
    indexVersionId: candidate.indexVersionId,
    doc: candidate.documentName,
    ext: candidate.ext,
    page: candidate.page,
    section: candidate.section,
    text: candidate.content,
    bm25: candidate.bm25Score,
    vec: candidate.vectorScore,
    rrf: candidate.rrfScore,
    ce: candidate.ceScore,
    kept: candidate.kept,
    drop: candidate.drop,
    matchedBy: candidate.matchedBy
  }
}

/** 证据门禁沿用已发布口径：按 `plan.requirements` 判定，`coverage` 是百分数。 */
export function evaluateOutcomeGate(
  candidates: Candidate[],
  kept: Candidate[],
  requirements: EvidenceRequirement[]
): GateResult {
  return evaluateGate(candidates, kept, requirements)
}
