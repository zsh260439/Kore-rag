/**
 * 负责：retrieval pipeline 的对外入口——证据门禁 / 查询理解 / 候选检索三层统一从这里导出。
 * 不负责：任何实现细节；外部只依赖本文件暴露的入口与类型。
 */

// ===== 契约 =====

export type {
  KnowledgeBaseRetrievalRuntimeConfig,
  KnowledgeBaseRuntimeConfig,
  KnowledgeIntentAgentQueryPlan,
  KnowledgeRetrievalSource,
  KnowledgeSearchDebugInfo,
  KnowledgeSearchHit,
  KnowledgeSearchScoreDetail
} from './contracts.js'

// ===== 证据门禁（evidence-gating）=====

export {
  buildKnowledgeQueryEvidencePlan,
  computeKnowledgeEvidenceCoverage,
  computeKnowledgeEvidenceScore,
  hasKnowledgeEvidenceRequirements,
  inferDocumentRole,
  resolveEvidenceGateStatus
} from './evidence-gating/knowledge-evidence-planner.js'
export type { KnowledgeEvidenceScore } from './evidence-gating/knowledge-evidence-planner.js'
export type { KnowledgeEvidencePlanInput } from './evidence-gating/knowledge-evidence-planner.types.js'
export {
  extractKnowledgeEvidenceFacts
} from './evidence-gating/knowledge-evidence-fact-extractor.js'
export type {
  KnowledgeEvidenceFact
} from './evidence-gating/knowledge-evidence-fact-extractor.js'

// ===== 查询理解（query-understanding）=====

export { detectKnowledgeQueryRuleSignal } from './query-understanding/knowledge-query-rule-router.js'
export {
  buildMissingFieldAnswer,
  buildMissingRequestedFieldAnswer,
  buildDeterministicAnswerIfComplete,
  filterSourcesByScope,
  normalizeScopeText,
  normalizeTopK,
  requireQuery,
  shouldAllowMixedKnowledgeAnswer
} from './query-understanding/knowledge-query.rules.js'
export type { KnowledgeQueryDebugInfo } from './query-understanding/knowledge-query.rules.js'
export {
  routeNoEvidence
} from './query-understanding/knowledge-query.answer-routing.js'
export type { NoEvidenceRoute } from './query-understanding/knowledge-query.answer-routing.js'

export {
  buildScopeTerms,
  compactStructuredExactTerms,
  extractNegatedIdentifiers,
  extractScopeObjects,
  filterRetrievalHints,
  refineQueryIntent,
  resolveRetrievalScope,
  stripNegatedClauses
} from './query-understanding/knowledge-query-engine.rules.js'
export type { RetrievalHintFilter } from './query-understanding/knowledge-query-engine.rules.js'
export {
  buildConstraintTerms,
  buildExcludedTerms,
  convertIntentAgentPlan,
  restrictAnalysisToExtraction,
  sanitizeAnalysisExpansions
} from './query-understanding/knowledge-query-engine.analysis.js'
export type { KnowledgeQueryConstraintTerms } from './query-understanding/knowledge-query-engine.analysis.js'
export {
  buildBm25Query,
  buildFallbackRetrievalHints,
  buildRetrievalHints,
  buildVectorQuery
} from './query-understanding/knowledge-query-engine.hints.js'
export {
  assembleKnowledgeQueryPlan,
  resolveExecutionProfile,
  resolveOpenSemanticEvidencePlan
} from './query-understanding/knowledge-query-engine.plan.js'
export type {
  KnowledgeQueryPlanBuildOptions,
  KnowledgeQueryPlanInput
} from './query-understanding/knowledge-query-engine.plan.js'
export { KnowledgeQueryEngineService } from './query-understanding/knowledge-query-engine.service.js'
export {
  KnowledgeQueryAnalysisService
} from './query-understanding/knowledge-query-analysis.service.js'
export type { KnowledgeQueryAnalyzer } from './query-understanding/knowledge-query-analysis.service.js'
export {
  buildKnowledgeQueryAnalysisSystemPrompt,
  buildKnowledgeQueryAnalysisUserPrompt
} from './query-understanding/knowledge-query-analysis.prompts.js'
export {
  parseAnalysisResult,
  sanitizeRequestedFields
} from './query-understanding/knowledge-query-analysis.parse.js'
export {
  expandStructuredIdentifierAliases,
  isCompactStructuredIdentifier
} from './query-understanding/knowledge-identifier-aliases.js'
export {
  buildMeaningfulExpansionKey,
  extractStructuredHints,
  isStructuredExactTerm,
  isTaskOnlyTerm
} from './query-understanding/knowledge-query-engine.terms.js'
export type {
  KnowledgeQueryAnalysis,
  KnowledgeQueryAnalysisInput,
  KnowledgeQueryConstraint,
  KnowledgeQueryEntity,
  KnowledgeQueryEvidencePlan,
  KnowledgeQueryPlan,
  KnowledgeQueryRetrievalHints,
  KnowledgeQueryRuleSignal,
  RagExecutionProfile,
  RagRetrievalMode,
  RagScopeMode,
  RagUserIntent
} from './query-understanding/knowledge-query-plan.types.js'

// ===== 候选检索（candidate-retrieval）=====

export { mergeKnowledgeRetrievalCandidates } from './candidate-retrieval/knowledge-hybrid-ranker.js'
export { mergeQueryLevelRrf } from './candidate-retrieval/knowledge-retrieval.rrf.js'
export type { QueryLevelRrfGroup } from './candidate-retrieval/knowledge-retrieval.rrf.js'
export {
  candidateToSearchHit,
  dedupeCandidates,
  dedupeAgentHits,
  maxNullableNumber,
  maxOptionalNumber,
  mergeMatchedBy,
  minNullableNumber,
  normalizeMetadataNumber,
  normalizeMetadataString
} from './candidate-retrieval/knowledge-retrieval.candidates.js'
export type { KnowledgeRetrievalCandidate } from './candidate-retrieval/knowledge-retrieval.types.js'
export {
  resolveCandidateLimit,
  resolveCeCandidateLimit,
  resolveMergedCandidateLimit
} from './candidate-retrieval/knowledge-retrieval.limits.js'
export {
  fetchCeRerankScores,
  shouldApplyCeRerank
} from './candidate-retrieval/knowledge-ce-ranker.js'
export {
  buildIdentifierFamilyKey,
  collectCoveredScopeObjects,
  computeHitSignal,
  containsExactTerm,
  countSiblingIdentifierConflicts,
  filterHitsForScope,
  hitMatchesScopeObject,
  isStructuredIdentifierTerm,
  splitScopeTerms
} from './candidate-retrieval/knowledge-retrieval.scope-match.js'
export type { KnowledgeHitSignal } from './candidate-retrieval/knowledge-retrieval.scope-match.js'
export {
  attachEvidenceScore,
  collectCoveredEvidenceTerms,
  computeUncoveredEvidenceGain,
  markEvidenceExpansionHit
} from './candidate-retrieval/knowledge-retrieval.evidence-score.js'
export type { CoveredEvidenceTerms } from './candidate-retrieval/knowledge-retrieval.evidence-score.js'
export {
  pickBestQueryRelevantSibling,
  pickBestUncoveredEvidenceSibling,
  requiresCompleteTaskContext,
  resolveContextSeedDocumentLimit,
  selectDiverseContextHits
} from './candidate-retrieval/knowledge-retrieval.context-select.js'
export {
  includeReferenceEvidence,
  shouldUseReferenceRecall
} from './candidate-retrieval/knowledge-retrieval.reference-evidence.js'
export {
  expandWeakEvidenceRetrieval,
  getScopeObjectValues,
  isOpenSemanticQuery,
  isRecoverableSemanticQuery,
  isWeakEvidence,
  shouldTriggerAgentSupplement
} from './candidate-retrieval/knowledge-retrieval.plan-rules.js'
export {
  collectCoveredFieldSlots,
  computeScopeCoverage,
  computeScopedEvidenceCoverage,
  countMissingSlotCoverage,
  findFieldSlotReplaceIndex,
  resolveEvidenceGate,
  resolveRagGateStatus,
  resolveRequiredScopeCoverage
} from './candidate-retrieval/knowledge-retrieval.coverage.js'
export type {
  QueryRecallDomain,
  RetrievalExecutionResult
} from './candidate-retrieval/knowledge-retrieval.run.types.js'
