/**
 * 负责：执行画像 → 检索提示（召回模式、融合权重、候选规模），以及 BM25 / 向量两路检索 query 文本。
 * 不负责：执行画像怎么定（见 .plan）、作用域对象解析（见 .rules）、计划拼装（见 .plan）。
 * 被谁调用：knowledge-query-engine.plan.ts 的 assembleKnowledgeQueryPlan。
 */

import type { KnowledgeBaseRuntimeConfig } from '../contracts.js'

import type {
  KnowledgeQueryAnalysis,
  KnowledgeQueryRetrievalHints,
  RagExecutionProfile,
  RagRetrievalMode
} from './knowledge-query-plan.types.js'

// ===== 1. 数值边界 =====

const WEIGHT_FLOOR = 0.4
const WEIGHT_CEILING = 3
const MULTIPLIER_RANGE = { min: 1, max: 12 } as const
const MIN_CANDIDATE_RANGE = { min: 1, max: 200 } as const
const MAX_CANDIDATE_RANGE = { min: 1, max: 400 } as const

/**
 * 非 exact 模式相对配置基线的权重系数。
 * 新增召回模式只需在这里加一行，裁剪与 clamp 统一在下面处理。
 */
const MODE_WEIGHT_FACTORS: Record<Exclude<RagRetrievalMode, 'exact'>, { bm25: number; vector: number }> = {
  keyword: { bm25: 1.25, vector: 0.85 },
  hybrid: { bm25: 1.1, vector: 1 },
  semantic: { bm25: 0.85, vector: 1.25 }
}

// ===== 2. 检索提示 =====

/** 画像的召回模式决定权重偏移，候选规模始终沿用运行时配置。 */
export function buildRetrievalHints(
  profile: RagExecutionProfile,
  runtimeConfig: KnowledgeBaseRuntimeConfig
): KnowledgeQueryRetrievalHints {
  const weights = resolveModeWeights(
    profile.retrievalMode,
    runtimeConfig.retrieval.bm25Weight,
    runtimeConfig.retrieval.vectorWeight
  )

  return {
    mode: profile.retrievalMode,
    bm25Weight: clampWeight(weights.bm25),
    vectorWeight: clampWeight(weights.vector),
    ...resolveCandidateLimits(runtimeConfig)
  }
}

/** 非 hybrid 模式给一份「更稳」的兜底策略：基线权重 + 放大一档候选集。 */
export function buildFallbackRetrievalHints(
  mode: RagRetrievalMode,
  runtimeConfig: KnowledgeBaseRuntimeConfig
): KnowledgeQueryRetrievalHints | null {
  if (mode === 'hybrid') {
    return null
  }

  return {
    mode: 'hybrid',
    bm25Weight: clampWeight(runtimeConfig.retrieval.bm25Weight),
    vectorWeight: clampWeight(runtimeConfig.retrieval.vectorWeight),
    ...resolveCandidateLimits(runtimeConfig, 1)
  }
}

function resolveModeWeights(
  mode: RagRetrievalMode,
  bm25Weight: number,
  vectorWeight: number
): { bm25: number; vector: number } {
  // exact 是绝对门槛，不走系数乘法：BM25 抬到 1.6 以上、向量压到 0.6 以下。
  if (mode === 'exact') {
    return { bm25: Math.max(bm25Weight, 1.6), vector: Math.min(vectorWeight, 0.6) }
  }

  const factor = MODE_WEIGHT_FACTORS[mode]
  return { bm25: bm25Weight * factor.bm25, vector: vectorWeight * factor.vector }
}

function resolveCandidateLimits(
  runtimeConfig: KnowledgeBaseRuntimeConfig,
  multiplierOffset = 0
): Pick<KnowledgeQueryRetrievalHints, 'candidateMultiplier' | 'minCandidateLimit' | 'maxCandidateLimit'> {
  const { candidateMultiplier, minCandidateLimit, maxCandidateLimit } = runtimeConfig.retrieval

  return {
    candidateMultiplier: clampInteger(
      candidateMultiplier + multiplierOffset,
      MULTIPLIER_RANGE.min,
      MULTIPLIER_RANGE.max
    ),
    minCandidateLimit: clampInteger(minCandidateLimit, MIN_CANDIDATE_RANGE.min, MIN_CANDIDATE_RANGE.max),
    maxCandidateLimit: clampInteger(maxCandidateLimit, MAX_CANDIDATE_RANGE.min, MAX_CANDIDATE_RANGE.max)
  }
}

// ===== 3. 两路检索 query =====

/** BM25 query：确定性与默认路由用原 query，open / general 用第一条语义改写。 */
export function buildBm25Query(
  normalizedQuery: string,
  analysis: KnowledgeQueryAnalysis | null,
  retrievalHints: string[] = []
): string {
  const base = analysis?.queryTypeRoute === 'deterministic'
    ? normalizedQuery
    : buildVectorQuery(normalizedQuery, analysis)

  // 会话记忆里的对象必须真的进检索词。否则「他的处置代码呢」这种省略主语的追问
  // 会丢掉上文文档，退化成全库关键词匹配。
  const missingHints = retrievalHints.filter((hint) => !base.includes(hint))
  return missingHints.length > 0 ? `${base} ${missingHints.join(' ')}` : base
}

/** 向量 query：open / general 用第一条语义改写，其余保持原 query。 */
export function buildVectorQuery(normalizedQuery: string, analysis: KnowledgeQueryAnalysis | null): string {
  if (!analysis) {
    return normalizedQuery
  }

  if (analysis.queryTypeRoute === 'open' || analysis.queryTypeRoute === 'general') {
    return analysis.semanticQueries[0] ?? normalizedQuery
  }

  return normalizedQuery
}

// ===== 4. 数值裁剪 =====

function clampWeight(value: number): number {
  return Math.min(Math.max(value, WEIGHT_FLOOR), WEIGHT_CEILING)
}

function clampInteger(value: number, min: number, max: number): number {
  return Math.min(Math.max(Math.round(value), min), max)
}
