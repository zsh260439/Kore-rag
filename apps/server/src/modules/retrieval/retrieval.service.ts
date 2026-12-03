import { API_ERROR } from '@kore/share-type'
import type { GateResult } from '@kore/share-type'
import type {
  Candidate,
  FixedRetrievalPlan,
  HitTestOptions,
  HitTestResult,
  KnowledgeSearchQuery,
  RetrievalOutcome,
  RetrievalPort
} from './retrieval.types.js'
import type { Pool } from 'pg'
import { normalizeQueryText, effectiveQuery, shapeQueryText } from '../../common/query-text.js'
import {
  evaluateOutcomeGate,
  fetchChannels,
  rankByPipeline,
  toOutcomeCandidate,
  toRetrievalHit,
  type RowRegistry
} from './pipeline-bridge.js'
import { assembleKnowledgeQueryPlan } from './pipeline/query-understanding/knowledge-query-engine.plan.js'
import { createFixedPlan } from '../query/fixed-plan.js'
import { DEFAULT_RETRIEVAL_CONFIG, HARD_LIMITS } from './retrieval.constants.js'
import { detectKnowledgeQueryRuleSignal } from './pipeline/query-understanding/knowledge-query-rule-router.js'
import type { KnowledgeQueryAnalysis } from './pipeline/query-understanding/knowledge-query-plan.types.js'
import type { KnowledgeQueryAnalysisService } from './pipeline/query-understanding/knowledge-query-analysis.service.js'
import { resolveCandidateLimit } from './pipeline/candidate-retrieval/knowledge-retrieval.limits.js'
import { buildEvidence } from './context-builder.js'
import type { KnowledgeSearchHit } from './pipeline/contracts.js'
import { createFullExecutionStage } from './full-execution.js'
import { loadChunkRows } from './row-loader.js'
import { hasKnowledgeEvidenceRequirements } from './pipeline/evidence-gating/knowledge-evidence-planner.js'
import type { KnowledgeQueryPlan } from './pipeline/query-understanding/knowledge-query-plan.types.js'
import type { RetrievalExecutionResult } from './pipeline/candidate-retrieval/knowledge-retrieval.run.types.js'

export interface RetrievalClock {
  nowMs(): number
}

/**
 * 流水线命中 → 漏斗候选。
 *
 * 这里只做形状转换：`kept/drop` 留空，交给 `buildEvidence` 按已发布口径赋值
 * （阈值只作用于向量相似度、topK 与字符预算决定 kept/budget）。
 */
function toFunnelCandidates(
  ordered: KnowledgeSearchHit[],
  rows: RowRegistry
): Candidate[] {
  return ordered.map((hit) => {
    const row = rows.get(hit.chunkId)
    if (row === undefined) {
      throw new Error(`检索命中缺少取数行：${hit.chunkId}`)
    }

    return toOutcomeCandidate({ hit, row, kept: false, drop: null })
  })
}

/** 检索依赖：查询分析（可选，缺省走纯规则信号）。 */
export interface RetrievalDeps {
  analysis?: KnowledgeQueryAnalysisService
  /** 真实 PG 路径启用完整 ExecutionStage；fixture 不启用。 */
  fullExecution?: {
    pool: Pool
    schema?: string
  }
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
    private readonly clock: RetrievalClock,
    private readonly deps: RetrievalDeps = {}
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
    const effectivePlan = await this.buildPipelinePlan(plan, search.query)

    if (this.deps.fullExecution !== undefined) {
      return await this.retrieveWithFullExecution({
        plan,
        effectivePlan,
        search,
        startedAt,
        signal
      })
    }

    const rows: RowRegistry = new Map()
    const recalled = await fetchChannels({
      port: this.port,
      search: {
        query: search.query,
        kbIds: search.kbIds,
        documentIds: search.documentIds,
        indexVersions: search.indexVersions
      },
      limit: search.limit,
      signal,
      rows
    })
    signal.throwIfAborted()

    const { ordered } = rankByPipeline({
      bm25Candidates: recalled.bm25Candidates,
      vectorCandidates: recalled.vectorCandidates,
      plan: effectivePlan,
      rrfK: plan.retrieval.rrfK,
      // 两路取数的条数就是 SQL 的 LIMIT；这里不再二次截断，
      // 否则 recalled 会小于合并后唯一数，破坏 duplicate/recalled 守恒。
      limit: recalled.bm25Candidates.length + recalled.vectorCandidates.length
    })

    const candidates = toFunnelCandidates(ordered, rows)
    const evidence = buildEvidence(candidates, {
      topK: plan.retrieval.finalK,
      // 上下文预算是「条数 × 单块目标」：设置页与 03 §6 CFG-05 都按 topK × targetChars 展示。
      // 只传 targetChars 会让预算退化成单块大小，topK 条里只留得下一条。
      targetChars: plan.retrieval.finalK * plan.retrieval.targetChars,
      lowScoreThreshold: plan.retrieval.lowScoreThreshold,
      requirements: plan.requirements
    })

    const kept = evidence.candidates.filter((candidate) => candidate.kept)
    const gate = evaluateOutcomeGate(evidence.candidates, kept, plan.requirements)

    return {
      planId: plan.planId,
      attempts: 1,
      candidates: evidence.candidates,
      evidence,
      gate,
      hits: [...kept, ...evidence.candidates.filter((candidate) => !candidate.kept)]
        .map((candidate, index) => toRetrievalHit(candidate, index + 1)),
      candidateLimit: search.limit,
      candidateCount: recalled.bm25Candidates.length + recalled.vectorCandidates.length,
      recalled: ordered.length,
      kept: evidence.keptCount,
      drops: {
        low_score: evidence.droppedByThreshold,
        duplicate: recalled.bm25Candidates.length + recalled.vectorCandidates.length - ordered.length,
        budget: evidence.droppedByBudget
      },
      ms: this.clock.nowMs() - startedAt
    }
  }

  /**
   * 完整执行路径：取数仍带 indexVersion/deleted_at 约束，算法交给迁移来的
   * ExecutionStage；结果再映射回已发布的 RetrievalOutcome 漏斗契约。
   */
  private async retrieveWithFullExecution(input: {
    plan: FixedRetrievalPlan
    effectivePlan: Awaited<ReturnType<RetrievalService['buildPipelinePlan']>>
    search: KnowledgeSearchQuery
    startedAt: number
    signal: AbortSignal
  }): Promise<RetrievalOutcome> {
    const full = this.deps.fullExecution
    if (full === undefined) {
      throw new Error('完整检索执行器未装配')
    }

    const stage = createFullExecutionStage({
      port: this.port,
      pool: full.pool,
      schema: full.schema,
      scope: {
        kbIds: input.search.kbIds,
        documentIds: input.search.documentIds,
        indexVersions: input.search.indexVersions
      }
    })
    const result = await stage.retrieveWithSecondLevelRrf({
      knowledgeBaseId: input.search.kbIds[0],
      plan: input.effectivePlan,
      hints: input.effectivePlan.retrieval,
      rrfK: input.plan.retrieval.rrfK,
      signal: input.signal,
      fallback: () => stage.retrieveWithHints({
        knowledgeBaseId: input.search.kbIds[0],
        plan: input.effectivePlan,
        hints: input.effectivePlan.retrieval,
        rrfK: input.plan.retrieval.rrfK,
        signal: input.signal
      })
    })
    input.signal.throwIfAborted()

    const candidateHits = result.candidateHits ?? result.hits
    const candidateHitIds = new Set(candidateHits.map((hit) => hit.chunkId))
    const contextExpansionHits = result.hits.filter((hit) => !candidateHitIds.has(hit.chunkId))
    const allHits = [...candidateHits, ...contextExpansionHits]
    const rows = await loadChunkRows({
      pool: full.pool,
      schema: full.schema,
      chunkIds: [...new Set(allHits.map((hit) => hit.chunkId))],
      kbIds: input.search.kbIds,
      indexVersions: input.search.indexVersions,
      documentIds: input.search.documentIds
    })
    input.signal.throwIfAborted()
    const keptIds = new Set(result.hits.map((hit) => hit.chunkId))
    const candidates = allHits.map((hit) => {
      const row = rows.get(hit.chunkId)
      if (row === undefined) {
        throw new Error(`完整检索命中缺少取数行：${hit.chunkId}`)
      }
      return toOutcomeCandidate({
        hit,
        row,
        kept: false,
        drop: null
      })
    })
    const selected = candidates.filter((candidate) => keptIds.has(candidate.chunkId))
    const lowScoreIds = new Set(
      selected
        .filter((candidate) =>
          input.plan.retrieval.lowScoreThreshold !== null &&
          candidate.vectorScore !== null &&
          candidate.vectorScore < input.plan.retrieval.lowScoreThreshold
        )
        .map((candidate) => candidate.chunkId)
    )
    const budgeted = applyContextBudget(
      selected.filter((candidate) => !lowScoreIds.has(candidate.chunkId)),
      input.plan.retrieval.finalK * input.plan.retrieval.targetChars
    )
    const finalKeptIds = new Set(budgeted.map((candidate) => candidate.chunkId))
    const finalCandidates = candidates.map((candidate) => {
      if (lowScoreIds.has(candidate.chunkId)) {
        return { ...candidate, kept: false, drop: 'low_score' as const }
      }
      if (finalKeptIds.has(candidate.chunkId)) {
        return { ...candidate, kept: true, drop: null }
      }
      return { ...candidate, kept: false, drop: 'budget' as const }
    })
    const kept = finalCandidates.filter((candidate) => candidate.kept)
    const evidence = {
      candidates: finalCandidates,
      items: kept.map((candidate, index) => ({
        evidenceId: `ev-${index + 1}`,
        citationIndex: index + 1,
        candidate
      })),
      keptCount: kept.length,
      chars: kept.reduce((total, candidate) => total + candidate.content.length, 0),
      droppedByThreshold: lowScoreIds.size,
      droppedByBudget: finalCandidates.length - kept.length - lowScoreIds.size
    }
    // A 方案：候选总量包含 BM25/向量/参考/上下文扩张；recalled 是这些来源的唯一并集。
    const candidateCount =
      result.bm25Candidates.length +
      result.vectorCandidates.length +
      (result.referenceCandidates?.length ?? 0) +
      contextExpansionHits.length
    const recalled = new Set(allHits.map((hit) => hit.chunkId)).size
    const gate = toFullGate(result, input.effectivePlan, candidateHits.length)

    return {
      planId: input.plan.planId,
      attempts: 1,
      candidates: finalCandidates,
      evidence,
      gate,
      hits: [...kept, ...finalCandidates.filter((candidate) => !candidate.kept)]
        .map((candidate, index) => toRetrievalHit(candidate, index + 1)),
      candidateLimit: result.candidateLimit,
      candidateCount,
      recalled,
      kept: kept.length,
      drops: {
        low_score: lowScoreIds.size,
        duplicate: candidateCount - recalled,
        budget: finalCandidates.length - kept.length - lowScoreIds.size
      },
      ms: this.clock.nowMs() - input.startedAt
    }
  }

  /**
   * 命中测试：与线上检索同一套管线（双通道 → RRF → 重排 → 选段），但只返回候选表。
   * 与 run 的区别只有两点：不生成答案、不跑证据门禁（requirements 为空）。
   * 寒暄路由在这里被强制走 knowledge —— 用户点「命中测试」就是明确要检索，不该被 direct 短路。
   */
  async hitTest(options: HitTestOptions): Promise<HitTestResult> {
    if (options.indexVersions.length === 0) {
      throw new RetrievalScopeError('命中测试未绑定 indexVersion')
    }
    const topK = Math.min(Math.max(1, Math.floor(options.topK ?? 10)), HARD_LIMITS.topK)
    const plan = createFixedPlan(
      {
        query: options.query,
        kbIds: options.kbIds,
        documentIds: options.documentIds ?? [],
        indexVersions: options.indexVersions,
        web: false,
        rewrite: options.rewrite ?? true,
        config: { ...DEFAULT_RETRIEVAL_CONFIG, ...options.config, finalK: topK },
        requirements: [],
        createdAt: new Date(this.clock.nowMs()).toISOString()
      },
      null
    )
    const outcome = await this.retrieve(
      { ...plan, route: 'knowledge', channels: ['knowledge'] },
      options.signal ?? AbortSignal.timeout(60_000)
    )
    return {
      query: options.query,
      /**
       * 命中测试不传证据需求，evidenceScore 恒为 0（它是按 requirements 算的）；
       * 这里回填展示分：CE 有值取 CE，否则取 RRF，界面才能显示「为什么排在这」。
       */
      candidates: outcome.candidates.map((candidate) => ({
        ...candidate,
        evidenceScore: candidate.ceScore ?? candidate.rrfScore
      })),
      candidateCount: outcome.candidateCount,
      recalled: outcome.recalled,
      kept: outcome.kept,
      drops: outcome.drops,
      ms: outcome.ms
    }
  }

  /**
   * 由固定计划的真实配置装配流水线计划：范围、意图、证据计划与召回提示全部来自它。
   * 查询分析是可选增强，失败已在分析服务内部降级为 null，不阻断检索。
   */
  private async buildPipelinePlan(plan: FixedRetrievalPlan, query: string) {
    const runtimeConfig = {
      retrieval: {
        previewTopK: plan.retrieval.finalK,
        workspaceTopK: plan.retrieval.finalK,
        candidateMultiplier: plan.retrieval.candidateMultiplier,
        minCandidateLimit: plan.retrieval.minCandidateLimit,
        maxCandidateLimit: plan.retrieval.maxCandidateLimit,
        bm25Weight: plan.retrieval.bm25Weight,
        vectorWeight: plan.retrieval.vectorWeight,
        queryAnalysisEnabled: plan.retrieval.queryAnalysisEnabled,
        queryAnalysisTemperature: 0
      },
      answer: { temperature: 0 }
    }
    const analysis: KnowledgeQueryAnalysis | null =
      plan.retrieval.queryAnalysisEnabled && this.deps.analysis !== undefined
        ? await this.deps.analysis.analyze({ originalQuery: query, normalizedQuery: query })
        : null

    return assembleKnowledgeQueryPlan({
      originalQuery: plan.query,
      normalizedQuery: query,
      ruleSignal: detectKnowledgeQueryRuleSignal(query),
      rawAnalysis: analysis,
      options: {
        runtimeConfig,
        requestedTopK: plan.retrieval.finalK,
        // 完整 ExecutionStage 对齐基准首轮 extract；旧 bridge 仍保留原有分析形态。
        analysisMode: this.deps.fullExecution === undefined ? undefined : 'extract'
      }
    })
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

function toFullGate(
  result: RetrievalExecutionResult,
  plan: KnowledgeQueryPlan,
  candidateCount: number
): GateResult {
  const hasRequirements = hasKnowledgeEvidenceRequirements(plan.evidencePlan)
  const factCoverage = hasRequirements
    ? Number((result.factCoverage * 100).toFixed(2))
    : null
  const status = result.evidenceGateStatus
  const reasonCodes =
    status === 'blocked'
      ? [candidateCount === 0 ? 'no_evidence' : 'no_evidence_after_filter']
      : status === 'degraded'
        ? ['requirements_missing']
        : []

  return {
    status,
    coverage: factCoverage ?? Number((result.scopeCoverage * 100).toFixed(2)),
    scopeCoverage: Number((result.scopeCoverage * 100).toFixed(2)),
    factCoverage,
    matchedRequirementIds: [],
    missingRequirementIds: [],
    reasonCodes
  }
}

function applyContextBudget(
  hits: Candidate[],
  targetChars: number
): Candidate[] {
  const selected: Candidate[] = []
  let chars = 0

  for (const hit of hits) {
    if (selected.length === 0 || chars + hit.content.length <= targetChars) {
      selected.push(hit)
      chars += hit.content.length
    }
  }

  return selected
}
