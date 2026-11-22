import type { RetrievalHit } from '@kore/share-type'
import type {
  Candidate,
  FixedRetrievalPlan,
  KnowledgeSearchQuery,
  RetrievalOutcome,
  RetrievalPort
} from './retrieval.types.js'
import { buildEvidence } from './context-builder.js'
import { extractStructuredTerms, evaluateGate } from './evidence-policy.js'
import { fuseChannels } from './fusion.js'
import { rerankCandidates } from './reranker.js'

export interface RetrievalClock {
  nowMs(): number
}

export const UNSUPPORTED_PLAN_ROUTE = 'PLAN_UNSUPPORTED_ROUTE'

/**
 * RAG 唯一检索编排：一次固定计划 → 双通道 → 融合 → 重排 → 选段 → 确定性 gate。
 * 本类不创建计划、不改 plan、不发起第二轮；恢复与动态工具属于 Agentic（架构测试守门）。
 */
export class RetrievalService {
  constructor(
    private readonly port: RetrievalPort,
    private readonly clock: RetrievalClock
  ) {}

  async retrieve(plan: FixedRetrievalPlan, signal: AbortSignal): Promise<RetrievalOutcome> {
    if (plan.route !== 'knowledge' || !plan.channels.includes('knowledge')) {
      throw new Error(`${UNSUPPORTED_PLAN_ROUTE}: ${plan.route}`)
    }

    const startedAt = this.clock.nowMs()
    const search = this.toSearchQuery(plan)
    const [bm25Rows, vectorRows] = await Promise.all([this.port.bm25(search), this.port.vector(search)])

    signal.throwIfAborted()

    const fusion = fuseChannels([{ channel: 'bm25', rows: bm25Rows }, { channel: 'vector', rows: vectorRows }], {
      rrfK: plan.retrieval.rrfK,
      bm25Weight: plan.retrieval.bm25Weight,
      vectorWeight: plan.retrieval.vectorWeight,
      limit: search.limit
    })

    const reranked = rerankCandidates(fusion.candidates, {
      structuredTerms: extractStructuredTerms(search.query),
      excludedTerms: [],
      ceScores: null
    })

    const evidence = buildEvidence(reranked, {
      topK: plan.retrieval.finalK,
      targetChars: plan.retrieval.targetChars,
      lowScoreThreshold: plan.retrieval.lowScoreThreshold,
      requirements: plan.requirements
    })

    const kept = evidence.candidates.filter((candidate) => candidate.kept)
    const gate = evaluateGate(evidence.candidates, kept, plan.requirements)

    return {
      planId: plan.planId,
      attempts: 1,
      candidates: evidence.candidates,
      evidence,
      gate,
      hits: toHits([...kept, ...evidence.candidates.filter((candidate) => !candidate.kept)]),
      candidateCount: fusion.candidateCount,
      recalled: fusion.recalled,
      kept: evidence.keptCount,
      drops: {
        low_score: evidence.droppedByThreshold,
        duplicate: fusion.duplicate,
        budget: evidence.droppedByBudget
      },
      ms: this.clock.nowMs() - startedAt
    }
  }

  private toSearchQuery(plan: FixedRetrievalPlan): KnowledgeSearchQuery {
    const candidateLimit = Math.min(
      Math.max(plan.retrieval.finalK * plan.retrieval.candidateMultiplier, plan.retrieval.minCandidateLimit),
      plan.retrieval.maxCandidateLimit
    )

    return {
      query: plan.rewrittenQuery ?? plan.query,
      kbIds: plan.kbIds,
      documentIds: plan.documentIds,
      indexVersions: plan.indexVersions,
      limit: candidateLimit
    }
  }
}

/** 命中表：kept 在前（引用编号 1..k），被丢弃候选在后，编号唯一且不重叠。 */
function toHits(ordered: Candidate[]): RetrievalHit[] {
  return ordered.map((candidate, index) => ({
    n: index + 1,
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
  }))
}
