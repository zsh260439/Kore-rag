import type { FixedRetrievalPlan, RetrievalOutcome, RetrievalPort } from './retrieval.types.js'

export interface RetrievalClock {
  nowMs(): number
}

export class RetrievalService {
  constructor(
    private readonly port: RetrievalPort,
    private readonly clock: RetrievalClock
  ) {}

  // RED STUB：不查询端口、不融合、不评估，返回空结果。
  async retrieve(plan: FixedRetrievalPlan, _signal: AbortSignal): Promise<RetrievalOutcome> {
    return {
      planId: plan.planId,
      attempts: 1,
      candidates: [],
      evidence: { items: [], keptCount: 0, chars: 0, droppedByThreshold: 0, droppedByBudget: 0 },
      gate: {
        status: 'blocked',
        coverage: null,
        scopeCoverage: null,
        factCoverage: null,
        matchedRequirementIds: [],
        missingRequirementIds: [],
        reasonCodes: []
      },
      hits: [],
      candidateCount: 0,
      recalled: 0,
      kept: 0,
      drops: { low_score: 0, duplicate: 0, budget: 0 },
      ms: null
    }
  }

  get queryPort(): RetrievalPort {
    return this.port
  }

  get retrievalClock(): RetrievalClock {
    return this.clock
  }
}
