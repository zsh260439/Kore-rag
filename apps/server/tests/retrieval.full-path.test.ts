/**
 * 负责：锁住生产真实路径确实走了完整 ExecutionStage，而不是旧的简化双通道。
 * 不负责：真实 PG / 真实 reranker 的网络集成（由 retrieval-pipeline 的 SQL 与 API 冒烟覆盖）。
 */

import { describe, expect, it } from 'vitest'
import type { Pool } from 'pg'

import { DEFAULT_RETRIEVAL_CONFIG } from '../src/modules/retrieval/retrieval.constants.js'
import { RetrievalService } from '../src/modules/retrieval/retrieval.service.js'
import type {
  ChunkRow,
  RetrievalPort
} from '../src/modules/retrieval/retrieval.types.js'
import { createFixedPlan } from '../src/modules/query/fixed-plan.js'
import type { KnowledgeQueryAnalysisService } from '../src/modules/retrieval/pipeline/query-understanding/knowledge-query-analysis.service.js'
import type { KnowledgeQueryAnalysis } from '../src/modules/retrieval/pipeline/query-understanding/knowledge-query-plan.types.js'

const KB_ID = '11111111-1111-4111-8111-111111111111'
const INDEX_VERSION_ID = '22222222-2222-4222-8222-222222222222'
const DOC_ID = '33333333-3333-4333-8333-333333333333'
const REVISION_ID = '44444444-4444-4444-8444-444444444444'

const bm25Row = row('chunk-bm25', 'S04-生鲜冷链配送温控标准.pdf', '异常件验收标准')
const vectorRow = row('chunk-vector', 'F159-冷链物流园入库货物验收标准.pdf', '异常件验收标准')
const referenceRow = row('chunk-reference', 'F159-冷链物流园入库货物验收标准.pdf', '异常件验收标准')

function row(chunkId: string, documentName: string, content: string): ChunkRow {
  return {
    chunkId,
    documentId: DOC_ID,
    revisionId: REVISION_ID,
    indexVersionId: INDEX_VERSION_ID,
    knowledgeBaseId: KB_ID,
    documentName,
    ext: 'pdf',
    page: 1,
    section: '异常件验收标准',
    sequence: 1,
    primaryTitle: '异常件验收标准',
    content,
    documentRole: null,
    tags: [],
    bm25Score: 10,
    vectorDistance: 0.2,
    deletedAt: null
  }
}

function fakeAnalysisService(): KnowledgeQueryAnalysisService {
  const analysis: KnowledgeQueryAnalysis = {
    queryTypeRoute: 'open',
    intent: 'exploratory',
    task: 'open_exploration',
    requestedFields: [],
    intentReason: 'test',
    needsExactMatch: false,
    needsProcedure: false,
    searchPhrases: ['异常件验收标准'],
    semanticQueries: ['异常件验收标准'],
    requiredTerms: ['异常件验收标准'],
    optionalTerms: [],
    excludedTerms: [],
    entities: [],
    constraints: []
  }

  return {
    analyze: async () => analysis
  } as unknown as KnowledgeQueryAnalysisService
}

function fakePool(): Pool {
  const client = {
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.startsWith('SET ')) return { rows: [] }
      if (sql.includes('c.id = ANY($1::uuid[])')) {
        const ids = new Set((params[0] as string[] | undefined) ?? [])
        return {
          rows: [bm25Row, vectorRow, referenceRow]
            .filter((item) => ids.has(item.chunkId))
            .map(toDbRow)
        }
      }
      if (sql.includes('"roleNameScore"')) {
        return {
          rows: [{
            chunkId: referenceRow.chunkId,
            documentId: referenceRow.documentId,
            documentName: referenceRow.documentName,
            sequence: referenceRow.sequence,
            sectionPath: referenceRow.section,
            primaryTitle: referenceRow.primaryTitle,
            content: referenceRow.content,
            roleNameScore: 120,
            evidenceMatchCount: 3
          }]
        }
      }
      return { rows: [] }
    },
    release: () => undefined
  }

  return {
    connect: async () => client
  } as unknown as Pool
}

function toDbRow(item: ChunkRow): Record<string, unknown> {
  return {
    chunkId: item.chunkId,
    documentId: item.documentId,
    revisionId: item.revisionId,
    indexVersionId: item.indexVersionId,
    knowledgeBaseId: item.knowledgeBaseId,
    documentName: item.documentName,
    ext: item.ext,
    page: item.page,
    section: item.section,
    sequence: item.sequence,
    primaryTitle: item.primaryTitle,
    content: item.content,
    documentRole: item.documentRole,
    tags: item.tags,
    bm25Score: null,
    vectorDistance: null,
    deletedAt: null
  }
}

function fakePort(): RetrievalPort {
  return {
    bm25: async () => [bm25Row],
    vector: async () => [vectorRow]
  }
}

describe('完整检索执行阶段', () => {
  it('生产真实路径会执行完整阶段，并把参考召回与上下文扩展映射回漏斗', async () => {
    delete process.env.RERANK_BASE_URL
    delete process.env.RERANK_API_KEY
    delete process.env.RERANK_MODEL

    const service = new RetrievalService(
      fakePort(),
      { nowMs: () => 1000 },
      {
        analysis: fakeAnalysisService(),
        fullExecution: { pool: fakePool() }
      }
    )
    const plan = createFixedPlan(
      {
        query: 'F159-冷链物流园入库货物验收标准 异常件验收标准',
        kbIds: [KB_ID],
        documentIds: [],
        indexVersions: [INDEX_VERSION_ID],
        web: false,
        rewrite: false,
        config: { ...DEFAULT_RETRIEVAL_CONFIG, queryAnalysisEnabled: true, finalK: 4 },
        requirements: [],
        createdAt: '2026-12-03T00:00:00.000Z'
      },
      null
    )

    const outcome = await service.retrieve(plan, new AbortController().signal)

    expect(outcome.candidateCount).toBeGreaterThanOrEqual(3)
    expect(outcome.recalled).toBeGreaterThan(outcome.kept)
    expect(outcome.candidates.some((candidate) => candidate.chunkId === referenceRow.chunkId)).toBe(true)
    expect(outcome.evidence.items.length).toBeGreaterThan(0)
    expect(outcome.gate.status).toBe('pass')
    expect(outcome.candidateCount).toBe(outcome.recalled + outcome.drops.duplicate)
    expect(outcome.recalled).toBe(outcome.kept + outcome.drops.low_score + outcome.drops.budget)
    expect(outcome.candidateCount).toBeGreaterThanOrEqual(outcome.recalled)
  })

  it('完整路径仍受 targetChars 预算约束，并保留 first-hit 规则', async () => {
    const service = new RetrievalService(
      fakePort(),
      { nowMs: () => 1000 },
      {
        analysis: fakeAnalysisService(),
        fullExecution: { pool: fakePool() }
      }
    )
    const plan = createFixedPlan(
      {
        query: 'F159-冷链物流园入库货物验收标准 异常件验收标准',
        kbIds: [KB_ID],
        documentIds: [],
        indexVersions: [INDEX_VERSION_ID],
        web: false,
        rewrite: false,
        config: {
          ...DEFAULT_RETRIEVAL_CONFIG,
          queryAnalysisEnabled: true,
          finalK: 1,
          targetChars: 10
        },
        requirements: [],
        createdAt: '2026-12-03T00:00:00.000Z'
      },
      null
    )

    const outcome = await service.retrieve(plan, new AbortController().signal)

    expect(outcome.kept).toBe(1)
    expect(outcome.evidence.chars).toBeLessThanOrEqual(10)
    expect(outcome.drops.budget).toBeGreaterThan(0)
  })

  it('完整路径响应取消信号', async () => {
    const service = new RetrievalService(
      fakePort(),
      { nowMs: () => 1000 },
      {
        analysis: fakeAnalysisService(),
        fullExecution: { pool: fakePool() }
      }
    )
    const plan = createFixedPlan(
      {
        query: '异常件验收标准',
        kbIds: [KB_ID],
        documentIds: [],
        indexVersions: [INDEX_VERSION_ID],
        web: false,
        rewrite: false,
        config: { ...DEFAULT_RETRIEVAL_CONFIG, queryAnalysisEnabled: true },
        requirements: [],
        createdAt: '2026-12-03T00:00:00.000Z'
      },
      null
    )
    const controller = new AbortController()
    controller.abort()

    await expect(service.retrieve(plan, controller.signal)).rejects.toThrow()
  })
})
