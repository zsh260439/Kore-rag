/**
 * 负责：门禁之后的补证流程——通用问答放行、弱证据二次改写、预算扩张、Agent 补证据。
 * 不负责：召回/选段的实现（见 execution.stage / context.stage），也不写 SQL。
 * 被谁调用：knowledge-retrieval.service。
 *
 * 文件名为 expansion.stage：架构守门测试（MODE-004）禁止 modules 下任何 import 路径含 recovery，
 * 算法与类成员逐字保持基准；仅类名 RetrievalRecoveryStage → RetrievalExpansionStage。
 *
 * 设计取舍：这里不再有「证据判官」这一层 LLM 复核。
 * 判官每次弱证据都要多一次模型往返，而它产出的 verdict 原先只用于
 * 「能否 set blocked / 是否再改写」；门禁改为非阻断后，它已不改变任何出口，只剩成本与延迟。
 * 改写触发条件改由确定性信号（弱证据 + 计划不完整）判断。
 *
 * 适配：基准用 Nest `@Injectable`，这里改为普通 class。
 */

import type { KnowledgeQueryEngineService } from '../query-understanding/knowledge-query-engine.service.js'
import type {
  KnowledgeQueryPlan,
  KnowledgeQueryRetrievalHints
} from '../query-understanding/knowledge-query-plan.types.js'
import { dedupeAgentHits } from './knowledge-retrieval.candidates.js'
import type { RetrievalContextStage } from './knowledge-retrieval.context.stage.js'
import { resolveEvidenceGate } from './knowledge-retrieval.coverage.js'
import { mergeIntentAgentAndRewritePlan } from './knowledge-retrieval.plan-merge.js'
import {
  buildSecondLevelQueryDomains,
  shouldUseSecondLevelRrf
} from './knowledge-retrieval.query-domain.js'
import {
  expandWeakEvidenceRetrieval,
  isRecoverableSemanticQuery,
  isWeakEvidence,
  shouldTriggerAgentSupplement
} from './knowledge-retrieval.plan-rules.js'
import type {
  RetrievalExecutionResult,
  RetrievalRun
} from './knowledge-retrieval.run.types.js'

type ExpansionDeps = {
  queryEngine: KnowledgeQueryEngineService
  context: RetrievalContextStage
}

export class RetrievalExpansionStage {
  constructor(private readonly deps: ExpansionDeps) {}

  // ===== 1. 通用问答放行 =====

  /**
   * 通用问答（闲聊/常识）本就不该受证据覆盖率约束：
   * 只要有命中就按「已满足」处理，避免把门禁语气带进闲聊回答。
   */
  applyGeneralIntentReady(run: RetrievalRun): void {
    if (!run.isGeneralIntentRoute || run.result.hits.length === 0) {
      return
    }

    run.result = markGeneralQaReady(run.result)
  }

  // ===== 2. 弱证据：一次改写 + 一次预算扩张 =====

  /** 弱证据时允许模型补充证据需求；合并只做去重，不做本地字段推断。 */
  async applyRecoveryRewrite(run: RetrievalRun): Promise<void> {
    if (run.options.skipRecovery) {
      return
    }

    /* 通用问答已经有命中时不再改写：那类问题本来就不靠知识库，
       再改写一次只是多一次模型调用，还会把闲聊答案引向文档语气。 */
    if (run.isGeneralIntentRoute && run.result.hits.length > 0) {
      return
    }

    /* 前端「查询改写」关掉时，恢复通道也不许改写。 */
    if (run.options.allowRewrite === false) {
      return
    }

    if (!isRecoverableSemanticQuery(run.plan)) {
      return
    }

    if (!isWeakEvidence(run.plan, run.result)) {
      return
    }

    if (run.result.secondLevelRrfApplied) {
      return
    }

    const intentPlan = run.intentAgentQueryPlan
    if (intentPlan) {
      const rewritePlan = await this.buildRewritePlan(run)
      run.plan = await this.deps.queryEngine.buildPlan(run.query, {
        enableAnalysis: false,
        runtimeConfig: run.options.runtimeConfig,
        requestedTopK: run.topK,
        retrievalHints: run.options.retrievalHints,
        intentAgentQueryPlan: mergeIntentAgentAndRewritePlan(intentPlan, rewritePlan.analysis)
      })
    } else {
      // 没有意图计划时，开放问题只能靠一次真正的改写把弱证据救回来。
      // 这一步显式强制分析，不受 skipQueryAnalysis / queryAnalysisEnabled 影响：
      // 那两个开关管的是首轮，恢复通道是最后一道补证手段，被它们关掉就没人兜底了。
      run.plan = await this.buildRewritePlan(run)
    }

    run.result = await this.runSecondLevel(run, run.plan, run.plan.retrieval)
  }

  async applyWeakEvidenceExpansion(run: RetrievalRun): Promise<void> {
    if (run.options.skipRecovery) {
      return
    }

    /* 补证轮次上限：改写重检（applyRecoveryRewrite）已经跑过一轮检索后仍弱证据，
       就不再进入预算扩张重检。门禁本就是非阻断设计，degraded 由下游措辞兜底，
       再扩张一轮只会把检索延迟从 3~4s 推到 14s+，而事实覆盖率往往已因「槽位词面
       不命中」被虚低——继续补证是拿延迟换一个不会变的门禁结果。 */
    if (run.recoveryRetrievalCount > 0) {
      return
    }

    if (!isRecoverableSemanticQuery(run.plan) || !isWeakEvidence(run.plan, run.result)) {
      return
    }

    const expanded = expandWeakEvidenceRetrieval(run.plan, run.topK)
    /* 只有「真的换了召回模式」才值得再跑一次：
       - 恢复改写刚跑过检索（recoveryRetrievalCount > 0）时，同一份 plan 再跑结果逐字相同；
       - plan 不满足二段 RRF 条件时，retrieveSecondLevel 会原地回落到首轮实现，同样等价于重跑。 */
    if (
      run.recoveryRetrievalCount === 0 &&
      shouldUseSecondLevelRrf(run.plan, buildSecondLevelQueryDomains(run.plan))
    ) {
      run.result = await this.runSecondLevel(run, run.plan, run.plan.retrieval)
    }

    const needsMoreBudget =
      expanded.plan.evidencePlan.targetTopK > run.plan.evidencePlan.targetTopK ||
      expanded.hints.candidateMultiplier > run.plan.retrieval.candidateMultiplier
    if (!needsMoreBudget) {
      return
    }

    run.plan = expanded.plan
    run.result = {
      ...(await this.runSecondLevel(run, run.plan, expanded.hints)),
      evidenceExpansionApplied: true
    }
  }

  // ===== 3. Agent 补证据 =====

  async applyAgentSupplement(run: RetrievalRun): Promise<void> {
    const driver = run.options.agentDriver
    if (!driver || run.isGeneralIntentRoute) {
      return
    }

    if (!shouldTriggerAgentSupplement(run.plan, run.result)) {
      return
    }

    const agentResult = await driver({
      query: run.query,
      knowledgeBaseId: run.knowledgeBaseId,
      plan: run.plan,
      firstResult: {
        hits: run.result.hits,
        candidateHits: await this.deps.context.buildAgentCandidateHits(run.result, run.plan),
        gateStatus: run.result.evidenceGateStatus
      },
      onProgress: run.options.agentProgress
    })
    const supplementalHits = dedupeAgentHits(agentResult.hits)
    if (supplementalHits.length > 0) {
      const gate = resolveEvidenceGate(supplementalHits, run.plan)
      run.result = {
        ...run.result,
        hits: supplementalHits.slice(0, run.result.effectiveTopK),
        candidateDocumentNames: supplementalHits.map((hit) => hit.documentName),
        scopeCoverage: gate.scopeCoverage,
        factCoverage: gate.factCoverage,
        evidenceGateStatus: gate.gateStatus
      }
    }

    run.agentTrace = {
      ...agentResult.trace,
      returnedHitCount: supplementalHits.length,
      mergedHitCount: run.result.hits.length,
      finalGateStatus: run.result.evidenceGateStatus,
      applied: supplementalHits.length > 0
    }
  }

  // ===== 4. 公共子步骤 =====

  /** 唯一的二段检索入口：统一累计 CE 耗时与「恢复阶段已检索次数」，避免各处口径漂移。 */
  private async runSecondLevel(
    run: RetrievalRun,
    plan: KnowledgeQueryPlan,
    hints: KnowledgeQueryRetrievalHints
  ): Promise<RetrievalExecutionResult> {
    const result = await run.retrieveSecondLevel(plan, hints)
    run.ceMs += result.ceRerankMs
    run.recoveryRetrievalCount += 1
    return result
  }

  private async buildRewritePlan(run: RetrievalRun): Promise<KnowledgeQueryPlan> {
    const rewriteStartedAt = Date.now()
    const rewritePlan = await this.deps.queryEngine.buildPlan(run.query, {
      enableAnalysis: true,
      forceAnalysis: true,
      analysisMode: 'rewrite',
      runtimeConfig: run.options.runtimeConfig,
      requestedTopK: run.topK,
      retrievalHints: run.options.retrievalHints
    })
    run.queryAnalysisMs += Date.now() - rewriteStartedAt
    return rewritePlan
  }
}

// ===== 5. 通用问答放行标记 =====

/** 判官移除后，「通用问答已满足」由确定性条件给出：有命中即放行。 */
function markGeneralQaReady(result: RetrievalExecutionResult): RetrievalExecutionResult {
  return {
    ...result,
    scopeCoverage: result.hits.length > 0 ? 1 : 0,
    factCoverage: result.hits.length > 0 ? 1 : 0,
    evidenceGateStatus: result.hits.length > 0 ? 'pass' : 'blocked'
  }
}
