import type { RetrievalHit } from '@kore/share-type'
import { API_ERROR } from '@kore/share-type'
import type {
  Candidate,
  FixedRetrievalPlan,
  KnowledgeSearchQuery,
  RetrievalOutcome,
  RetrievalPort
} from './retrieval.types.js'
import { normalizeQueryText, effectiveQuery, shapeQueryText } from '../../common/query-text.js'
import { buildEvidence } from './context-builder.js'
import { extractStructuredTerms, evaluateGate } from './evidence-policy.js'
import { fuseChannels } from './fusion.js'
import { rerankCandidates } from './reranker.js'
import { resolveCandidateLimit } from './pipeline/candidate-retrieval/knowledge-retrieval.limits.js'

export interface RetrievalClock {
  nowMs(): number
}

export class RetrievalScopeError extends Error {
  readonly code = API_ERROR.invalidInput

  constructor(reason: string) {
    super(`检索范围为空：${reason}`)
    this.name = 'RetrievalScopeError'
  }
}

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
      throw new Error(`${API_ERROR.planUnsupportedRoute}: ${plan.route}`)
    }
    if (plan.indexVersions.length === 0) {
      throw new RetrievalScopeError('plan 未绑定 indexVersion')
    }

    const startedAt = this.clock.nowMs()
    const search = this.toSearchQuery(plan)
    const [bm25Rows, vectorRows] = await Promise.all([this.port.bm25(search), this.port.vector(search)])

    signal.throwIfAborted()

    const fusion = fuseChannels([{ channel: 'bm25', rows: bm25Rows }, { channel: 'vector', rows: vectorRows }], {
      rrfK: plan.retrieval.rrfK,
      bm25Weight: plan.retrieval.bm25Weight,
      vectorWeight: plan.retrieval.vectorWeight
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
      candidateLimit: search.limit,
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
    const { retrieval } = plan
    // 候选规模沿用迁移自基准的同一份计算：只读候选倍数与上下限，权重/模式不参与，
    // 因此传的就是本计划自身的真实值，不是另一套执行期参数。
    const candidateLimit = resolveCandidateLimit(retrieval.finalK, {
      mode: 'hybrid',
      bm25Weight: retrieval.bm25Weight,
      vectorWeight: retrieval.vectorWeight,
      candidateMultiplier: retrieval.candidateMultiplier,
      minCandidateLimit: retrieval.minCandidateLimit,
      maxCandidateLimit: retrieval.maxCandidateLimit
    })

    return {
      query: normalizeQueryText(shapeQueryText(effectiveQuery(plan.query, plan.rewrittenQuery))),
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
