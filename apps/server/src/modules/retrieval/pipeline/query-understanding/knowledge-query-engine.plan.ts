/**
 * 负责：把规则信号、分析结果、作用域与运行时配置合成对外唯一产物 KnowledgeQueryPlan，并定执行画像。
 * 不负责：调用 LLM（见 .service）、词表（.terms）、分析清洗（.analysis）、规则（.rules）、提示（.hints）。
 * 被谁调用：knowledge-query-engine.service.ts 的 buildPlan。
 */

import type {
  KnowledgeBaseRuntimeConfig,
  KnowledgeIntentAgentQueryPlan
} from '../contracts.js'

import { buildKnowledgeQueryEvidencePlan } from '../evidence-gating/knowledge-evidence-planner.js'

import {
  buildConstraintTerms,
  buildExcludedTerms,
  restrictAnalysisToExtraction,
  sanitizeAnalysisExpansions
} from './knowledge-query-engine.analysis.js'
import {
  buildBm25Query,
  buildFallbackRetrievalHints,
  buildRetrievalHints,
  buildVectorQuery
} from './knowledge-query-engine.hints.js'
import {
  buildScopeTerms,
  extractNegatedIdentifiers,
  filterRetrievalHints,
  refineQueryIntent,
  resolveRetrievalScope,
  stripNegatedClauses
} from './knowledge-query-engine.rules.js'
import type {
  KnowledgeQueryAnalysis,
  KnowledgeQueryPlan,
  KnowledgeQueryRuleSignal,
  RagExecutionProfile,
  RagScopeMode,
  RagUserIntent,
  ResolvedRetrievalScope
} from './knowledge-query-plan.types.js'

// ===== 1. 入参 =====

export type KnowledgeQueryPlanBuildOptions = {
  enableAnalysis?: boolean
  forceAnalysis?: boolean
  analysisMode?: 'extract' | 'rewrite'
  runtimeConfig: KnowledgeBaseRuntimeConfig
  requestedTopK?: number
  retrievalHints?: string[]
  intentAgentQueryPlan?: KnowledgeIntentAgentQueryPlan
}

export type KnowledgeQueryPlanInput = {
  originalQuery: string
  normalizedQuery: string
  ruleSignal: KnowledgeQueryRuleSignal
  /** 未清洗的 LLM / agent 分析结果；清洗在本模块内完成。 */
  rawAnalysis: KnowledgeQueryAnalysis | null
  options: KnowledgeQueryPlanBuildOptions
}

// ===== 2. 主入口 =====

export function assembleKnowledgeQueryPlan(input: KnowledgeQueryPlanInput): KnowledgeQueryPlan {
  const { originalQuery, normalizedQuery, options } = input
  const analysis = sanitizeAnalysisExpansions(input.rawAnalysis, normalizedQuery)
  const retrievalAnalysis = options.analysisMode === 'extract'
    ? restrictAnalysisToExtraction(analysis)
    : analysis

  const constraintTerms = buildConstraintTerms(retrievalAnalysis)
  // 排除词有两个来源：LLM 分析给的，以及规则层从「不要…」「排除…」里读出来的。
  // 后者在关闭分析时仍然有效，是唯一能挡住「不要进入 PDF-ENE-01」的通道。
  const excludedTerms = Array.from(new Set([
    ...buildExcludedTerms(retrievalAnalysis),
    ...extractNegatedIdentifiers(normalizedQuery, input.ruleSignal.exactTerms)
  ]))
  const retrievalHintFilter = filterRetrievalHints(normalizedQuery, options.retrievalHints)
  const scopeTerms = buildScopeTerms(
    retrievalAnalysis,
    constraintTerms.required,
    excludedTerms,
    input.ruleSignal.exactTerms,
    normalizedQuery
  )
  const scope = resolveRetrievalScope(scopeTerms, retrievalHintFilter.applied, excludedTerms)
  const searchQuery = stripNegatedClauses(normalizedQuery, excludedTerms)
  const initialEvidencePlan = buildKnowledgeQueryEvidencePlan({
    normalizedQuery,
    analysis: retrievalAnalysis,
    scopeTerms,
    optionalTerms: constraintTerms.optional,
    excludedTerms,
    requestedTopK: options.requestedTopK ?? options.runtimeConfig.retrieval.workspaceTopK
  })
  const executionProfile = resolveExecutionProfile(retrievalAnalysis, scope, normalizedQuery)
  const evidencePlan = resolveOpenSemanticEvidencePlan(initialEvidencePlan, executionProfile)
  const retrieval = buildRetrievalHints(executionProfile, options.runtimeConfig)

  return {
    originalQuery,
    normalizedQuery,
    bm25Query: buildBm25Query(searchQuery, retrievalAnalysis, retrievalHintFilter.applied),
    vectorQuery: buildVectorQuery(searchQuery, retrievalAnalysis),
    rewriteApplied: options.analysisMode === 'rewrite' && analysis !== null,
    analysis: retrievalAnalysis,
    ruleSignal: input.ruleSignal,
    entities: analysis?.entities ?? [],
    constraints: analysis?.constraints ?? [],
    scopeTerms,
    excludedTerms,
    retrievalHintTerms: retrievalHintFilter.applied,
    droppedRetrievalHintTerms: retrievalHintFilter.dropped,
    retrievalHintConflict: retrievalHintFilter.conflict,
    scope,
    executionProfile,
    evidencePlan,
    retrieval,
    fallbackRetrieval: buildFallbackRetrievalHints(retrieval.mode, options.runtimeConfig)
  }
}

// ===== 3. 执行画像 =====

export function resolveExecutionProfile(
  analysis: KnowledgeQueryAnalysis | null,
  scope: ResolvedRetrievalScope,
  normalizedQuery = ''
): RagExecutionProfile {
  // 模型给的 task 先过一遍确定性规则：用途问法、是非问句、无字段的伪 fact_lookup
  // 都会改变召回与作答形态，靠模型自己标并不可靠。
  const userIntent = refineQueryIntent(
    analysis?.task,
    normalizedQuery,
    analysis?.requestedFields?.length ?? 0
  ) ?? 'general'

  return {
    userIntent,
    task: userIntent,
    scopeMode: scope.mode,
    retrievalMode: resolveProfileRetrievalMode(userIntent, scope.mode),
    answerMode: resolveAnswerMode(userIntent, scope.mode)
  }
}

/** 任务类型决定召回模式；同样的事实查询，没锁到对象时只能退到关键词召回。 */
function resolveProfileRetrievalMode(userIntent: RagUserIntent, scopeMode: RagScopeMode) {
  switch (userIntent) {
    case 'comparison':
    case 'summary':
      return scopeMode === 'unscoped' ? 'semantic' : 'hybrid'
    case 'procedure':
      return 'hybrid'
    // 证据是否够下结论，要同时看原文措辞和语义近邻，单走向量会漏掉否定表述。
    case 'boundary_decision':
      return 'hybrid'
    case 'fact_lookup':
      return scopeMode === 'unscoped' ? 'keyword' : 'exact'
    case 'open_exploration':
    case 'general':
    default:
      return 'semantic'
  }
}

/** 回答形态：先看是否需要澄清，再看是否根本不需要检索。 */
function resolveAnswerMode(
  userIntent: RagUserIntent,
  scopeMode: RagScopeMode
): RagExecutionProfile['answerMode'] {
  if (scopeMode === 'needs_clarification') {
    return 'clarify'
  }

  if (userIntent === 'general' && scopeMode === 'unscoped') {
    return 'general'
  }

  if (userIntent === 'open_exploration' && scopeMode === 'unscoped') {
    return 'mixed'
  }

  return 'rag'
}

// ===== 4. 开放语义证据放宽 =====

/** 开放语义题没有字段槽位可锚定，固定 4 条摘录不够，先放到 6~8 条同轮证据。 */
export function resolveOpenSemanticEvidencePlan(
  evidencePlan: KnowledgeQueryPlan['evidencePlan'],
  executionProfile: RagExecutionProfile
): KnowledgeQueryPlan['evidencePlan'] {
  if (executionProfile.userIntent !== 'open_exploration' || evidencePlan.fieldSlots.length > 0) {
    return evidencePlan
  }

  return {
    ...evidencePlan,
    targetTopK: Math.min(Math.max(evidencePlan.targetTopK, 6), 8),
    maxTopK: 8
  }
}
