import type {
  Citation,
  GateResult,
  GenerationTrace,
  PublicError,
  RetrievalHit,
  RetrievalTrace,
  RunPayload,
  RunSnapshot,
  RunSpan,
  RunStatus,
  StopReason
} from '@kore/share-type'
import { processKindOf } from '@kore/share-type'
import type {
  EvidenceRequirement,
  FixedRetrievalPlan,
  RetrievalOutcome
} from '../retrieval/retrieval.types.js'

const EMPTY_GATE: GateResult = {
  status: 'blocked',
  coverage: null,
  scopeCoverage: null,
  factCoverage: null,
  matchedRequirementIds: [],
  missingRequirementIds: [],
  reasonCodes: ['not_executed']
}

export interface PayloadInput {
  snapshot: RunSnapshot
  status: RunStatus
  started: string
  answer: string
  rewrittenQuery: string | null
  stopReason: StopReason | null
  plan: FixedRetrievalPlan | null
  retrieval: RetrievalOutcome | null
  generation: GenerationTrace
  stages: RunSpan[]
  model: string | null
  error: PublicError | null
}

const CITATION_MARKER = /\[(\d+)\]/g

/** 引用只能映射到同 run、同 revision、同 indexVersion 的 kept 证据。 */
export function mapCitations(hits: RetrievalHit[], answer: string): { citations: Citation[]; citationErrors: string[] } {
  const byNumber = new Map<number, RetrievalHit>()
  for (const hit of hits) {
    if (hit.kept) {
      byNumber.set(hit.n, hit)
    }
  }

  const citations = new Map<number, Citation>()
  const citationErrors: string[] = []

  for (const match of answer.matchAll(CITATION_MARKER)) {
    const n = Number(match[1])
    const hit = byNumber.get(n)
    if (!hit) {
      citationErrors.push(`DANGLING_CITATION:${match[0]}`)
      continue
    }

    citations.set(n, {
      n,
      chunkId: hit.chunkId,
      documentId: hit.documentId,
      revisionId: hit.revisionId,
      indexVersionId: hit.indexVersionId,
      page: hit.page,
      section: hit.section,
      text: hit.text
    })
  }

  return {
    citations: [...citations.values()].sort((left, right) => left.n - right.n),
    citationErrors
  }
}

/** 空/弱证据的受限回答：只陈述真实缺失，不补充未经检索的事实。 */
export function buildGapAnswer(gate: GateResult, requirements: EvidenceRequirement[]): string {
  if (gate.status === 'blocked') {
    const missing = requirements.filter((item) => gate.missingRequirementIds.includes(item.id))
    const missingText = missing.length > 0 ? `缺失项：${missing.map((item) => item.id).join('、')}。` : ''
    return `当前知识库检索没有返回可用证据，无法给出有依据的回答。${missingText}本次不会追加第二轮检索。`
  }

  return '检索到的证据不足以完整支持结论，以下内容只覆盖已命中的片段，缺失部分不做推断。'
}

function buildRetrievalTrace(input: PayloadInput): RetrievalTrace {
  const config = input.plan?.retrieval
  const retrieval = input.retrieval

  return {
    attempts:
      retrieval === null
        ? []
        : [
            {
              attempt: 1,
              channel: 'knowledge',
              plan: {
                route: input.plan?.route ?? 'direct',
                channels: input.plan?.channels ?? [],
                indexVersions: input.plan?.indexVersions ?? []
              },
              planDiff: {},
              toolCalls: [],
              candidateCount: retrieval.candidateCount,
              recalled: retrieval.recalled,
              kept: retrieval.kept,
              gate: retrieval.gate,
              ms: retrieval.ms,
              status: 'ok'
            }
          ],
    stopReason: input.stopReason,
    topK: config?.finalK ?? 0,
    candidateLimit: config?.maxCandidateLimit ?? 0,
    bm25Weight: config?.bm25Weight ?? 0,
    vectorWeight: config?.vectorWeight ?? 0,
    rrfK: config?.rrfK ?? 0,
    candidateCount: retrieval?.candidateCount ?? 0,
    recalled: retrieval?.recalled ?? 0,
    kept: retrieval?.kept ?? 0,
    drops: retrieval?.drops ?? { low_score: 0, duplicate: 0, budget: 0 }
  }
}

export function buildRunPayload(input: PayloadInput): RunPayload {
  const { snapshot } = input
  const gate = input.retrieval?.gate ?? EMPTY_GATE
  const { citations, citationErrors } = mapCitations(input.retrieval?.hits ?? [], input.answer)
  const citedDocuments = new Set(citations.map((citation) => citation.documentId))
  const markerCount = [...input.answer.matchAll(CITATION_MARKER)].length

  return {
    mode: snapshot.mode,
    think: snapshot.think,
    processKind: processKindOf(snapshot),
    narrativeVersion: snapshot.narrativeVersion,
    trace: {
      id: snapshot.runId,
      status: input.status,
      started: input.started,
      user: 'local-user',
      ws: 'Kore-Rag',
      mode: snapshot.mode,
      think: snapshot.think,
      processKind: processKindOf(snapshot),
      narrativeVersion: snapshot.narrativeVersion,
      model: input.model,
      q: snapshot.query,
      rewritten: input.rewrittenQuery,
      stopEnum: input.stopReason,
      ans: input.answer,
      tin: input.generation.usage.input,
      tout: input.generation.usage.output,
      ttft: input.generation.ttft,
      candidateCount: input.retrieval?.candidateCount ?? 0,
      recalled: input.retrieval?.recalled ?? 0,
      kept: input.retrieval?.kept ?? 0,
      cites: markerCount,
      citedEvidenceCount: citations.length,
      citedDocumentCount: citedDocuments.size,
      gate,
      drops: input.retrieval?.drops ?? { low_score: 0, duplicate: 0, budget: 0 },
      executionMetrics: {
        retrievalAttempts: input.retrieval === null ? 0 : 1,
        agentToolCalls: 0,
        selfCheckCount: 0,
        reasoningEventCount: 0,
        reasoningMs: null
      }
    },
    query: {
      raw: snapshot.query,
      normalized: snapshot.query.trim().replace(/\s+/g, ' '),
      rewritten: input.rewrittenQuery,
      scope: { knowledgeBaseIds: snapshot.kbIds, documentIds: snapshot.documentIds },
      capabilities: {
        mode: snapshot.mode,
        think: snapshot.think,
        web: snapshot.web,
        rewrite: snapshot.rewrite
      },
      analysis: null
    },
    retrieval: buildRetrievalTrace(input),
    generation: input.generation,
    stages: input.stages,
    hits: input.retrieval?.hits ?? [],
    citations,
    citationErrors,
    agentic: null,
    error: input.error
  }
}
