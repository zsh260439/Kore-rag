import { createHash } from 'node:crypto'
import type {
  EvidenceRequirement,
  FixedRetrievalPlan,
  PlanRoute,
  RetrievalConfig
} from '../retrieval/retrieval.types.js'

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

const GREETING = /^(你好|您好|嗨|hi|hello|在吗)/i

/** 确定性路由：只有寒暄等 direct 场景跳过检索；知识问题一律进入固定检索管线。 */
export function decideRoute(query: string, _kbIds: string[]): Extract<PlanRoute, 'direct' | 'knowledge'> {
  const normalized = query.replace(/[。！？，、\s]/g, '')
  return GREETING.test(normalized) ? 'direct' : 'knowledge'
}

/**
 * 一个 run 只调用一次：根据发送快照和确定性规则生成计划。
 * D-25 未确认 → 只建 knowledge 通道，web 许可只记录在 run 快照，不进入本次计划。
 */
export function createFixedPlan(input: PlanInput, rewrittenQuery: string | null): FixedRetrievalPlan {
  const route = decideRoute(input.query, input.kbIds)

  return {
    planId: hashPlan(input, rewrittenQuery, route),
    route,
    query: input.query,
    rewrittenQuery,
    kbIds: [...input.kbIds],
    documentIds: [...input.documentIds],
    indexVersions: [...input.indexVersions],
    channels: route === 'knowledge' ? ['knowledge'] : [],
    retrieval: { ...input.config },
    requirements: input.requirements.map((requirement) => ({ ...requirement, terms: [...requirement.terms] })),
    createdAt: input.createdAt
  }
}

function hashPlan(input: PlanInput, rewrittenQuery: string | null, route: PlanRoute): string {
  const fingerprint = [
    route,
    input.query,
    rewrittenQuery ?? '',
    input.kbIds.join(','),
    input.documentIds.join(','),
    input.indexVersions.join(','),
    input.config.bm25Weight,
    input.config.vectorWeight,
    input.config.rrfK,
    input.config.finalK,
    input.config.lowScoreThreshold ?? 'null',
    input.requirements.map((requirement) => `${requirement.id}:${requirement.terms.join('|')}`).join(';')
  ].join('::')

  return `plan-${createHash('sha1').update(fingerprint).digest('hex').slice(0, 10)}`
}
