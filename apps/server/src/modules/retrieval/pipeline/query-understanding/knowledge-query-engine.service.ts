/**
 * 负责：查询理解的编排——归一化入参、决定是否调用 LLM 分析、把结果交给计划合成。
 * 不负责：词表（.terms）、分析清洗（.analysis）、规则判定（.rules）、计划与提示（.plan / .hints）。
 * 被谁调用：knowledge.module.ts 注册为 provider，knowledge-query.service.ts 与 knowledge-retrieval.service.ts 注入使用。
 *
 * 适配说明：基准用 Nest `@Injectable` + `BadRequestException`。当前项目无 Nest，改为普通类，
 * 空 query 的报错改为与基准同文案的普通 Error（见偏离清单）。
 */

import { normalizeQueryText } from '../internal/text.js'

import type { KnowledgeQueryAnalysisService } from './knowledge-query-analysis.service.js'
import { convertIntentAgentPlan } from './knowledge-query-engine.analysis.js'
import { assembleKnowledgeQueryPlan } from './knowledge-query-engine.plan.js'
import type {
  KnowledgeQueryPlanBuildOptions,
  KnowledgeQueryPlanInput
} from './knowledge-query-engine.plan.js'
import { detectKnowledgeQueryRuleSignal } from './knowledge-query-rule-router.js'
import type { KnowledgeQueryAnalysis, KnowledgeQueryPlan } from './knowledge-query-plan.types.js'

// ===== 1. 服务 =====

export class KnowledgeQueryEngineService {
  constructor(private readonly knowledgeQueryAnalysisService: KnowledgeQueryAnalysisService) {}

  async buildPlan(query: string, options: KnowledgeQueryPlanBuildOptions): Promise<KnowledgeQueryPlan> {
    // 原始 query 保留给调试面板；归一化只做文本清洗，不做语义改写。
    const originalQuery = query
    const normalizedQuery = normalizeQueryText(originalQuery)

    if (!normalizedQuery) {
      throw new Error('Query is empty')
    }

    const ruleSignal = detectKnowledgeQueryRuleSignal(normalizedQuery)
    const rawAnalysis = await this.resolveAnalysis(originalQuery, normalizedQuery, options)

    return assembleKnowledgeQueryPlan({
      originalQuery,
      normalizedQuery,
      ruleSignal,
      rawAnalysis,
      options
    } satisfies KnowledgeQueryPlanInput)
  }

  // ===== 2. 分析来源 =====

  /**
   * 三条来源互斥：意图 agent 已给计划 → 直接转换；显式关闭分析或计划为空 → 不分析；
   * 其余才真正调用 LLM（forceAnalysis 只影响是否复用缓存，是下游分析的职责）。
   */
  private async resolveAnalysis(
    originalQuery: string,
    normalizedQuery: string,
    options: KnowledgeQueryPlanBuildOptions
  ): Promise<KnowledgeQueryAnalysis | null> {
    const intentPlan = options.intentAgentQueryPlan
    if (intentPlan) {
      return convertIntentAgentPlan(intentPlan)
    }

    if (intentPlan !== undefined || options.enableAnalysis === false) {
      return null
    }

    return this.knowledgeQueryAnalysisService.analyze({ originalQuery, normalizedQuery })
  }
}
