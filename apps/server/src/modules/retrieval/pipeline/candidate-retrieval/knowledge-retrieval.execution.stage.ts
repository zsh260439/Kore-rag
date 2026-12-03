/**
 * 负责：一次检索执行的完整装配——候选规模、三路召回、融合、CE、重排、上下文组装、覆盖率与门禁。
 * 不负责：补证/判官的流程决策（见 expansion.stage），也不写任何 SQL（见 recall.stage 与 context.stage）。
 * 被谁调用：knowledge-retrieval.service。
 *
 * 适配：基准注入 Nest service，这里改为结构化端口，签名逐字一致。
 */

import type { KnowledgeSearchHit } from '../contracts.js'
import { hasKnowledgeEvidenceRequirements } from '../evidence-gating/knowledge-evidence-planner.js'
import type {
  KnowledgeQueryPlan,
  KnowledgeQueryRetrievalHints
} from '../query-understanding/knowledge-query-plan.types.js'
import { fetchCeRerankScores, shouldApplyCeRerank } from './knowledge-ce-ranker.js'
import { mergeKnowledgeRetrievalCandidates } from './knowledge-hybrid-ranker.js'
import { candidateToSearchHit, dedupeCandidates } from './knowledge-retrieval.candidates.js'
import type { RetrievalContextStage } from './knowledge-retrieval.context.stage.js'
import {
  computeScopeCoverage,
  computeScopedEvidenceCoverage,
  resolveRagGateStatus
} from './knowledge-retrieval.coverage.js'
import {
  resolveCandidateLimit,
  resolveCeCandidateLimit,
  resolveMergedCandidateLimit
} from './knowledge-retrieval.limits.js'
import {
  buildSecondLevelQueryDomains,
  shouldUseSecondLevelRrf
} from './knowledge-retrieval.query-domain.js'
import type { RetrievalRecallStage } from './knowledge-retrieval.recall.stage.js'
import { includeReferenceEvidence } from './knowledge-retrieval.reference-evidence.js'
import { applyDeterministicRerank } from './knowledge-retrieval.rerank.js'
import { mergeQueryLevelRrf } from './knowledge-retrieval.rrf.js'
import type { RetrievalExecutionResult } from './knowledge-retrieval.run.types.js'
import {
  constrainFinalEvidenceToExplicitScope,
  ensureScopeObjectCoverage
} from './knowledge-retrieval.scope-selection.js'
import type { KnowledgeRetrievalCandidate } from './knowledge-retrieval.types.js'

// ===== 1. 收尾流水线的中间结果 =====

type FinalizedHits = {
  completedHits: KnowledgeSearchHit[]
  rerankedHits: KnowledgeSearchHit[]
  ceScoreMap: Map<string, number> | null
  ceRerankMs: number
  scopeCoverage: number
  factCoverage: number
  gateStatus: 'pass' | 'degraded' | 'blocked'
}

export class RetrievalExecutionStage {
  constructor(
    private readonly recall: RetrievalRecallStage,
    private readonly context: RetrievalContextStage
  ) {}

  // ===== 2. 基础召回 =====

  async retrieveWithHints(input: {
    knowledgeBaseId: string | undefined
    plan: KnowledgeQueryPlan
    hints: KnowledgeQueryRetrievalHints
    rrfK?: number
    signal?: AbortSignal
  }): Promise<RetrievalExecutionResult> {
    const effectiveTopK = input.plan.evidencePlan.targetTopK
    const baseCandidateLimit = resolveCandidateLimit(effectiveTopK, input.hints)
    const candidateLimit = resolveCeCandidateLimit(baseCandidateLimit, effectiveTopK, input.hints, input.plan)
    const recalled = await this.recall.recallBase({
      knowledgeBaseId: input.knowledgeBaseId,
      plan: input.plan,
      limit: candidateLimit
    })
    input.signal?.throwIfAborted()
    const mergedHits = mergeKnowledgeRetrievalCandidates(
      [...recalled.bm25Candidates, ...recalled.referenceCandidates],
      recalled.vectorCandidates,
      resolveMergedCandidateLimit(candidateLimit, input.plan),
      {
        bm25Weight: input.hints.bm25Weight,
        vectorWeight: input.hints.vectorWeight,
        rrfK: input.rrfK
      }
    )
    const finalized = await this.finalizeHits({
      mergedHits,
      referenceCandidates: recalled.referenceCandidates,
      plan: input.plan,
      signal: input.signal
    })

    return buildExecutionResult({
      hints: input.hints,
      bm25Candidates: recalled.bm25Candidates,
      vectorCandidates: recalled.vectorCandidates,
      referenceCandidates: recalled.referenceCandidates,
      finalized,
      effectiveTopK,
      candidateLimit,
      secondLevelRrfApplied: false,
      secondLevelRrfQueries: []
    })
  }

  // ===== 3. 二段 RRF =====

  /** 多查询域各自召回后按 RRF 合并；不满足二段条件时交回调用方的单域实现。 */
  async retrieveWithSecondLevelRrf(input: {
    knowledgeBaseId: string | undefined
    plan: KnowledgeQueryPlan
    hints: KnowledgeQueryRetrievalHints
    rrfK?: number
    signal?: AbortSignal
    fallback: () => Promise<RetrievalExecutionResult>
  }): Promise<RetrievalExecutionResult> {
    const domains = buildSecondLevelQueryDomains(input.plan)
    if (!shouldUseSecondLevelRrf(input.plan, domains)) {
      return input.fallback()
    }

    const effectiveTopK = input.plan.evidencePlan.targetTopK
    const baseCandidateLimit = resolveCandidateLimit(effectiveTopK, input.hints)
    const candidateLimit = resolveCeCandidateLimit(baseCandidateLimit, effectiveTopK, input.hints, input.plan)
    const mergedCandidateLimit = resolveMergedCandidateLimit(candidateLimit, input.plan)
    const domainLimit = Math.max(
      mergedCandidateLimit,
      Math.ceil(candidateLimit / Math.max(domains.length, 1))
    )

    const recalled = await this.recallAllDomains({
      knowledgeBaseId: input.knowledgeBaseId,
      plan: input.plan,
      hints: input.hints,
      domains,
      domainLimit,
      candidateLimit,
      rrfK: input.rrfK,
      signal: input.signal
    })
    const mergedHits = mergeQueryLevelRrf(
      recalled.groups,
      mergedCandidateLimit,
      input.rrfK
    )
    const finalized = await this.finalizeHits({
      mergedHits,
      referenceCandidates: recalled.referenceCandidates,
      plan: input.plan,
      signal: input.signal
    })

    return buildExecutionResult({
      hints: input.hints,
      bm25Candidates: dedupeCandidates(recalled.domainResults.flatMap((result) => result.bm25Candidates)),
      vectorCandidates: dedupeCandidates(recalled.domainResults.flatMap((result) => result.vectorCandidates)),
      referenceCandidates: recalled.referenceCandidates,
      finalized,
      effectiveTopK,
      candidateLimit,
      secondLevelRrfApplied: true,
      secondLevelRrfQueries: domains.map((domain) => domain.label)
    })
  }

  /** 各查询域与参考证据并行召回，参考证据作为独立一路参与 RRF。 */
  private async recallAllDomains(input: {
    knowledgeBaseId: string | undefined
    plan: KnowledgeQueryPlan
    hints: KnowledgeQueryRetrievalHints
    domains: ReturnType<typeof buildSecondLevelQueryDomains>
    domainLimit: number
    candidateLimit: number
    rrfK?: number
    signal?: AbortSignal
  }): Promise<{
    domainResults: Awaited<ReturnType<RetrievalRecallStage['recallDomain']>>[]
    referenceCandidates: KnowledgeRetrievalCandidate[]
    groups: Array<{ label: string; hits: KnowledgeSearchHit[] }>
  }> {
    const [domainResults, referenceCandidates] = await Promise.all([
      Promise.all(input.domains.map((domain) =>
        this.recall.recallDomain({
          knowledgeBaseId: input.knowledgeBaseId,
          domain,
          hints: input.hints,
          limit: input.domainLimit,
          rrfK: input.rrfK
        })
      )),
      this.recall.recallReference({
        knowledgeBaseId: input.knowledgeBaseId,
        plan: input.plan,
        limit: input.candidateLimit
      })
    ])
    input.signal?.throwIfAborted()

    const referenceHits = referenceCandidates
      .slice(0, Math.min(input.candidateLimit, 40))
      .map(candidateToSearchHit)

    return {
      domainResults,
      referenceCandidates,
      groups: [
        ...domainResults.map((result) => ({ label: result.domain.label, hits: result.hits })),
        ...(referenceHits.length > 0 ? [{ label: 'reference', hits: referenceHits }] : [])
      ]
    }
  }

  // ===== 4. 收尾流水线 =====

  /** 融合后的统一收尾：CE 精排 → 确定性重排 → 选段 → scope/字段补位 → 参考证据 → 覆盖度与门禁。 */
  private async finalizeHits(input: {
    mergedHits: KnowledgeSearchHit[]
    referenceCandidates: KnowledgeRetrievalCandidate[]
    plan: KnowledgeQueryPlan
    signal?: AbortSignal
  }): Promise<FinalizedHits> {
    let ceScoreMap: Map<string, number> | null = null
    let ceRerankMs = 0
    if (shouldApplyCeRerank(input.plan)) {
      const ceStartedAt = Date.now()
      ceScoreMap = await fetchCeRerankScores(
        input.mergedHits,
        input.plan.originalQuery,
        input.signal
      )
      ceRerankMs = Date.now() - ceStartedAt
    }
    input.signal?.throwIfAborted()

    /* CE 只参与排序，不再按相对分数删候选：删候选曾把含正确答案的块整条丢掉，
       而「证据不足」的判断交给下游措辞，不交给「分数低于 topScore×0.15」这种阈值。 */
    const rerankedHits = applyDeterministicRerank(input.mergedHits, input.plan, ceScoreMap)
    const contextHits = await this.context.assembleEvidenceContext(rerankedHits, input.plan)
    const objectCoveredHits = ensureScopeObjectCoverage(contextHits, rerankedHits, input.plan)
    const fieldCoveredHits = await this.context.ensureFieldSlotCoverage(
      objectCoveredHits,
      rerankedHits,
      input.plan
    )
    const completedHits = constrainFinalEvidenceToExplicitScope(
      includeReferenceEvidence(fieldCoveredHits, input.referenceCandidates, input.plan),
      input.plan
    )
    const hasEvidenceRequirements = hasKnowledgeEvidenceRequirements(input.plan.evidencePlan)
    const factCoverage = hasEvidenceRequirements
      ? computeScopedEvidenceCoverage(completedHits, input.plan)
      : 0
    const scopeCoverage = computeScopeCoverage(completedHits, input.plan)
    const gateStatus = resolveRagGateStatus({
      plan: input.plan,
      hits: completedHits,
      scopeCoverage,
      factCoverage,
      hasEvidenceRequirements
    })

    return {
      completedHits,
      rerankedHits,
      ceScoreMap,
      ceRerankMs,
      scopeCoverage,
      factCoverage,
      gateStatus
    }
  }
}

// ===== 5. 结果装配 =====

function buildExecutionResult(input: {
  hints: KnowledgeQueryRetrievalHints
  bm25Candidates: KnowledgeRetrievalCandidate[]
  vectorCandidates: KnowledgeRetrievalCandidate[]
  referenceCandidates: KnowledgeRetrievalCandidate[]
  finalized: FinalizedHits
  effectiveTopK: number
  candidateLimit: number
  secondLevelRrfApplied: boolean
  secondLevelRrfQueries: string[]
}): RetrievalExecutionResult {
  return {
    hints: input.hints,
    bm25Candidates: input.bm25Candidates,
    vectorCandidates: input.vectorCandidates,
    candidateHits: input.finalized.rerankedHits,
    referenceCandidates: input.referenceCandidates,
    hits: input.finalized.completedHits,
    effectiveTopK: input.effectiveTopK,
    candidateLimit: input.candidateLimit,
    ceCandidateCount: input.finalized.ceScoreMap?.size ?? 0,
    candidateDocumentNames: input.finalized.rerankedHits.map((hit) => hit.documentName),
    ceRerankMs: input.finalized.ceRerankMs,
    secondLevelRrfApplied: input.secondLevelRrfApplied,
    secondLevelRrfQueries: input.secondLevelRrfQueries,
    scopeCoverage: input.finalized.scopeCoverage,
    factCoverage: input.finalized.factCoverage,
    /* 一次执行本身不知道自己是「常规召回」还是「弱证据扩张」——这个标记由 recovery 阶段
       在真正抬高预算后打。这里给 false 才是对的：原先用「命中里有没有 matchedBy 为空」
       来推断，把「向量独中」误标成「扩张已生效」，导致该字段几乎恒 false 且语义漂移。 */
    evidenceExpansionApplied: false,
    evidenceGateStatus: input.finalized.gateStatus
  }
}
