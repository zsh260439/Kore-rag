import type { EvidenceRequirement, FixedRetrievalPlan, PlanRoute, RetrievalConfig } from '../retrieval/retrieval.types.js'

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

// RED STUB：不判定路由。
export function decideRoute(_query: string, _kbIds: string[]): Extract<PlanRoute, 'direct' | 'knowledge'> {
  return 'knowledge'
}

// RED STUB：计划 ID 为空，未固化任何字段。
export function createFixedPlan(input: PlanInput, _rewrittenQuery: string | null): FixedRetrievalPlan {
  return {
    planId: '',
    route: 'knowledge',
    rewrittenQuery: null,
    kbIds: [],
    documentIds: [],
    indexVersions: [],
    channels: [],
    retrieval: input.config,
    requirements: [],
    createdAt: input.createdAt
  }
}
