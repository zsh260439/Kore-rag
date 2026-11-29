import { createHash } from 'node:crypto'
import type {
  EvidenceRequirement,
  FixedRetrievalPlan,
  PlanRoute,
  RetrievalConfig
} from '../retrieval/retrieval.types.js'
import { clampConfig } from '../retrieval/retrieval.constants.js'

export interface PlanInput {
  query: string
  kbIds: string[]
  documentIds: string[]
  indexVersions: string[]
  web: boolean
  rewrite: boolean
  config: RetrievalConfig
  requirements: EvidenceRequirement[]
  createdAt: string
}

/** 整词匹配的寒暄集合；不做前缀匹配，避免 highway/history 一类知识问题被误判 direct。 */
const GREETINGS = new Set(['你好', '您好', '嗨', 'hi', 'hello', '在吗', '在么', '你好在吗', '您好在吗'])

/** 确定性路由：只有寒暄跳过检索；知识问题一律进入固定检索管线。 */
export function decideRoute(query: string): Extract<PlanRoute, 'direct' | 'knowledge'> {
  const normalized = query.replace(/[。！？，、\s]/g, '').toLowerCase()

  return GREETINGS.has(normalized) ? 'direct' : 'knowledge'
}

/**
 * 一个 run 只调用一次：根据发送快照和确定性规则生成计划。
 * D-25 未确认 → 只建 knowledge 通道，web 许可只记录在 run 快照，不进入本次计划。
 * 配置在计划创建时 clamp 到硬上限，执行期不再二次修正。
 */
export function createFixedPlan(input: PlanInput, rewrittenQuery: string | null): FixedRetrievalPlan {
  const config = clampConfig(input.config)
  const route = decideRoute(input.query)

  return {
    planId: hashPlan(input, config, rewrittenQuery, route),
    route,
    query: input.query,
    rewrittenQuery,
    kbIds: [...input.kbIds],
    documentIds: [...input.documentIds],
    indexVersions: [...input.indexVersions],
    channels: route === 'knowledge' ? ['knowledge'] : [],
    retrieval: config,
    requirements: input.requirements.map((requirement) => ({ ...requirement, terms: [...requirement.terms] })),
    createdAt: input.createdAt
  }
}

function hashPlan(
  input: PlanInput,
  config: RetrievalConfig,
  rewrittenQuery: string | null,
  route: PlanRoute
): string {
  const fingerprint = [
    route,
    input.query,
    rewrittenQuery ?? '',
    input.kbIds.join(','),
    input.documentIds.join(','),
    input.indexVersions.join(','),
    config.bm25Weight,
    config.vectorWeight,
    config.rrfK,
    config.finalK,
    config.candidateMultiplier,
    config.minCandidateLimit,
    config.maxCandidateLimit,
    config.lowScoreThreshold ?? 'null',
    config.ceEnabled,
    config.targetChars,
    config.queryAnalysisEnabled,
    input.requirements.map((requirement) => `${requirement.id}:${requirement.terms.join('|')}`).join(';')
  ].join('::')

  return `plan-${createHash('sha1').update(fingerprint).digest('hex').slice(0, 10)}`
}
