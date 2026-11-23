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
} from '../../retrieval/retrieval.types.js'
import { normalizeQueryText } from '../../../common/query-text.js'

const CITATION_MARKER = /\[(\d+)\]/g

/** direct 路由不检索：证据门禁不适用，用显式 not_required 表示，而不是伪造 blocked。 */
function resolveGate(retrieval: RetrievalOutcome | null, route: string): GateResult {
  if (retrieval !== null) return retrieval.gate

  return {
    status: 'pass',
    coverage: null,
    scopeCoverage: null,
    factCoverage: null,
    matchedRequirementIds: [],
    missingRequirementIds: [],
    reasonCodes: [`not_required:${route}`]
  }
}

export interface CitationScope {
  indexVersions: string[]
  documentIds: string[]
}

export interface CitationMapping {
  citations: Citation[]
  citationErrors: string[]
  /** 答案里出现过的引用标记总数（含非法与重复）。 */
  markerCount: number
  /** 成功映射到 kept 证据的标记次数（重复标记计多次，与 06 的 cites 口径一致）。 */
  validMarkerCount: number
}

/**
 * 引用映射：只接受同 run、同 revision、同 indexVersion 且在 plan scope 内的 kept 证据。
 * 越界编号、越界文档、跨 indexVersion 一律进 citationErrors，不静默丢弃。
 */
export function mapCitations(
  hits: RetrievalHit[],
  answer: string,
  scope?: CitationScope
): CitationMapping {
  const byNumber = new Map<number, RetrievalHit>()
  for (const hit of hits) {
    if (hit.kept) {
      byNumber.set(hit.n, hit)
    }
  }

  const citations = new Map<number, Citation>()
  const citationErrors: string[] = []
  let markerCount = 0
  let validMarkerCount = 0

  for (const match of answer.matchAll(CITATION_MARKER)) {
    markerCount += 1
    const n = Number(match[1])
    const hit = byNumber.get(n)
    if (!hit) {
      citationErrors.push(`DANGLING_CITATION:${match[0]}`)
      continue
    }
    if (scope !== undefined && !withinScope(hit, scope)) {
      citationErrors.push(`OUT_OF_SCOPE_CITATION:${match[0]}`)
      continue
    }

    validMarkerCount += 1
    citations.set(n, {
      n,
      chunkId: hit.chunkId,
      documentId: hit.documentId,
      revisionId: hit.revisionId,
      indexVersionId: hit.indexVersionId,
      page: hit.page,
      section: hit.section,
      text: hit.text,
      documentName: hit.doc || null,
      score: hit.bm25 ?? null
    })
  }

  return {
    citations: [...citations.values()].sort((left, right) => left.n - right.n),
    citationErrors,
    markerCount,
    validMarkerCount
  }
}

function withinScope(hit: RetrievalHit, scope: CitationScope): boolean {
  const indexOk = scope.indexVersions.includes(hit.indexVersionId)
  const documentOk = scope.documentIds.length === 0 || scope.documentIds.includes(hit.documentId)

  return indexOk && documentOk
}

/** 空/弱证据的受限回答：只陈述真实缺失，不补充未经检索的事实。 */
export function buildGapAnswer(gate: GateResult, requirements: EvidenceRequirement[]): string {
  const missing = requirements.filter((item) => gate.missingRequirementIds.includes(item.id))

  if (gate.status === 'blocked') {
    const missingText = missing.length > 0 ? `缺失项：${missing.map((item) => item.id).join('、')}。` : ''
    return `当前知识库检索没有返回可用证据，无法给出有依据的回答。${missingText}本次不会追加第二轮检索。`
  }

  return '检索到的证据不足以完整支持结论，以下内容只覆盖已命中的片段，缺失部分不做推断。'
}

export interface PayloadInput {
  snapshot: RunSnapshot
  status: RunStatus
  started: string
  answer: string
  rewrittenQuery: string | null
  stopReason: StopReason | null
  plan: FixedRetrievalPlan
  retrieval: RetrievalOutcome | null
  generation: GenerationTrace
  stages: RunSpan[]
  model: string | null
  error: PublicError | null
  /** 引用映射结果由执行器只解析一次后传入，避免同一文本解析两遍。 */
  citationMapping: CitationMapping
}

function buildRetrievalTrace(input: PayloadInput): RetrievalTrace {
  const { plan, retrieval } = input
  const shared = {
    stopReason: input.stopReason,
    topK: plan.retrieval.finalK,
    candidateMultiplier: plan.retrieval.candidateMultiplier,
    bm25Weight: plan.retrieval.bm25Weight,
    vectorWeight: plan.retrieval.vectorWeight,
    rrfK: plan.retrieval.rrfK
  }

  if (retrieval === null) {
    return {
      ...shared,
      attempts: [],
      candidateLimit: null,
      candidateCount: null,
      recalled: null,
      kept: null,
      drops: null
    }
  }

  return {
    ...shared,
    attempts: [
      {
        attempt: 1,
        channel: 'knowledge',
        plan: {
          route: plan.route,
          channels: plan.channels,
          indexVersions: plan.indexVersions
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
    candidateLimit: retrieval.candidateLimit,
    candidateCount: retrieval.candidateCount,
    recalled: retrieval.recalled,
    kept: retrieval.kept,
    drops: retrieval.drops
  }
}

export function buildRunPayload(input: PayloadInput): RunPayload {
  const { snapshot, citationMapping } = input
  const gate = resolveGate(input.retrieval, input.plan.route)
  const retrievalTrace = buildRetrievalTrace(input)
  const citedDocuments = new Set(citationMapping.citations.map((citation) => citation.documentId))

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
      candidateCount: retrievalTrace.candidateCount,
      recalled: retrievalTrace.recalled,
      kept: retrievalTrace.kept,
      cites: citationMapping.validMarkerCount,
      citedEvidenceCount: citationMapping.citations.length,
      citedDocumentCount: citedDocuments.size,
      gate,
      drops: retrievalTrace.drops,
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
      normalized: normalizeQueryText(snapshot.query),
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
    retrieval: retrievalTrace,
    generation: input.generation,
    stages: input.stages,
    hits: input.retrieval === null ? [] : input.retrieval.hits,
    citations: citationMapping.citations,
    citationErrors: citationMapping.citationErrors,
    agentic: null,
    error: input.error
  }
}
