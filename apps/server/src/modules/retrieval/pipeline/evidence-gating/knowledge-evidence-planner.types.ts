/**
 * 负责：证据规划的数据结构——单个 chunk 的打分结果与计划构建入参。
 * 不负责：词表数据（见 .terms）与任何判定逻辑（见 .plan / .coverage / .gate）。
 * 被谁调用：knowledge-evidence-planner.* 系列全部文件；外部经由主文件的 re-export 取类型。
 */

import type { KnowledgeQueryAnalysis } from '../query-understanding/knowledge-query-plan.types.js'

// ===== 1. 打分结果 =====

/** 单个 chunk 的证据打分：score 用于排序，coverage 用于门禁，matched* 用于解释与调试。 */
export type KnowledgeEvidenceScore = {
  score: number
  coverage: number
  matchedIdentifiers: string[]
  matchedNumericTerms: string[]
  matchedFieldSlots: string[]
  matchedEvidenceTerms: string[]
  documentRole: string
}

// ===== 2. 计划入参 =====

/**
 * 计划构建入参。normalizedQuery 用于判定「是不是真的要事实」，
 * scopeTerms 参与标识符收集，其余词项由调用方做初筛后传入。
 */
export type KnowledgeEvidencePlanInput = {
  normalizedQuery: string
  analysis: KnowledgeQueryAnalysis | null
  scopeTerms: string[]
  optionalTerms: string[]
  excludedTerms: string[]
  requestedTopK: number
}
