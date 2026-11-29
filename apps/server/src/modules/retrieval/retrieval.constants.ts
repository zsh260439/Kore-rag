import type { RetrievalConfig } from './retrieval.types.js'

/** 共享默认值与硬上限；run 快照里的执行值不得超硬上限。 */
export const RRF_K_DEFAULT = 60

export const HARD_LIMITS = {
  topK: 12,
  minCandidateLimit: 20,
  maxCandidateLimit: 120
} as const

export const DEFAULT_RETRIEVAL_CONFIG: RetrievalConfig = {
  bm25Weight: 1,
  vectorWeight: 1,
  rrfK: RRF_K_DEFAULT,
  finalK: 4,
  candidateMultiplier: 6,
  minCandidateLimit: HARD_LIMITS.minCandidateLimit,
  maxCandidateLimit: HARD_LIMITS.maxCandidateLimit,
  lowScoreThreshold: null,
  ceEnabled: false,
  targetChars: 1200,
  queryAnalysisEnabled: true
}

/** 排序权重只允许 [0,1]；非法配置在发布/启动时拒绝，不在执行期静默修正。 */
export function clampConfig(config: RetrievalConfig): RetrievalConfig {
  return {
    ...config,
    finalK: Math.min(Math.max(1, Math.floor(config.finalK)), HARD_LIMITS.topK),
    maxCandidateLimit: Math.min(config.maxCandidateLimit, HARD_LIMITS.maxCandidateLimit)
  }
}
