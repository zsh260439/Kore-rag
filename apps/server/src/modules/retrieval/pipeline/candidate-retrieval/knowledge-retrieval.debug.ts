/**
 * 负责：把运行态折算成对外的检索 debug 信息（字段、耗时、来源、门禁结论）。
 * 不负责：任何检索决策，纯读取。
 * 被谁调用：knowledge-retrieval.service。
 */

import type { KnowledgeSearchDebugInfo } from '../contracts.js'

import type { RetrievalRun } from './knowledge-retrieval.run.types.js'

// ===== 1. 组装 =====

export function buildSearchDebugInfo(
  run: RetrievalRun,
  retrievalElapsedMs: number,
  embeddingElapsedMs = 0
): KnowledgeSearchDebugInfo {
  const { plan, result, options } = run

  return {
    originalQuery: plan.originalQuery,
    normalizedQuery: plan.normalizedQuery,
    bm25Query: plan.bm25Query,
    vectorQuery: plan.vectorQuery,
    rewriteApplied: plan.rewriteApplied,
    bm25Weight: result.hints.bm25Weight,
    vectorWeight: result.hints.vectorWeight,
    bm25HitCount: result.bm25Candidates.length,
    vectorHitCount: result.vectorCandidates.length,
    candidateLimit: result.candidateLimit,
    ceCandidateCount: result.ceCandidateCount,
    candidateDocumentNames: result.candidateDocumentNames,
    // 旧 fallback 通道已废弃，字段保留给前端 debug 面板。
    fallbackApplied: false,
    ragUserIntent: plan.executionProfile.userIntent,
    ragScopeMode: plan.executionProfile.scopeMode,
    ragRetrievalMode: plan.executionProfile.retrievalMode,
    ragAnswerMode: plan.executionProfile.answerMode,
    scopeCoverage: result.scopeCoverage,
    factCoverage: result.factCoverage,
    retrievalScopeObjects: plan.scope.objects,
    excludedTerms: plan.excludedTerms,
    evidenceTerms: plan.evidencePlan.evidenceTerms,
    evidenceFieldSlots: plan.evidencePlan.fieldSlots,
    evidenceNumericTerms: plan.evidencePlan.numericTerms,
    effectiveTopK: result.effectiveTopK,
    evidenceExpansionApplied: result.evidenceExpansionApplied,
    evidenceGateStatus: result.evidenceGateStatus,
    agentTrace: run.agentTrace,
    intentAgentTrace: options.intentAgentTrace,
    secondLevelRrfApplied: result.secondLevelRrfApplied,
    secondLevelRrfQueries: result.secondLevelRrfQueries,
    appliedMemoryRetrievalHints: plan.retrievalHintTerms,
    droppedMemoryRetrievalHints: plan.droppedRetrievalHintTerms,
    memoryHintConflict: plan.retrievalHintConflict,
    stageTimingsMs: {
      queryAnalysis: run.queryAnalysisMs,
      retrieval: retrievalElapsedMs,
      embedding: embeddingElapsedMs,
      ce: run.ceMs
    }
  }
}
