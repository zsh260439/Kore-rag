import { describe, expect, it } from 'vitest'
import { DEFAULT_RETRIEVAL_CONFIG } from '../src/modules/retrieval/retrieval.constants.js'
import { RetrievalService } from '../src/modules/retrieval/retrieval.service.js'
import type { FixedRetrievalPlan, RetrievalConfig } from '../src/modules/retrieval/retrieval.types.js'
import { buildBm25Sql } from '../src/modules/retrieval/bm25-search.js'
import { buildVectorSql, cosineSimilarity } from '../src/modules/retrieval/vector-search.js'
import { createFixedPlan, decideRoute } from '../src/modules/query/fixed-plan.js'
import { rewriteOnce } from '../src/modules/query/rewrite.service.js'
import { mapCitations } from '../src/modules/runs/run-payload.js'
import { CORPUS } from './fixtures/corpus.js'
import { createPort } from './fixtures/retrieval-port.js'
import { createClock } from './fixtures/clock.js'

function createService() {
  const port = createPort(CORPUS)
  const clock = createClock()

  return { service: new RetrievalService(port, { nowMs: () => clock.nowMs() }), port }
}

function makePlan(
  configOverrides: Partial<RetrievalConfig> = {},
  planOverrides: Partial<FixedRetrievalPlan> = {}
): FixedRetrievalPlan {
  const plan = createFixedPlan(
    {
      query: '冷链药品运输温度要求',
      kbIds: ['kb-1'],
      documentIds: [],
      indexVersions: ['idx-7'],
      web: false,
      rewrite: false,
      config: { ...DEFAULT_RETRIEVAL_CONFIG, ...configOverrides },
      requirements: [],
      createdAt: '2026-11-23T00:00:00.000Z'
    },
    null
  )

  return { ...plan, ...planOverrides }
}

const signal = new AbortController().signal

describe('RAG-001 固定计划', () => {
  it('同一输入快照产生同一 planId，且计划字段被固化', () => {
    const first = makePlan()
    const second = makePlan()

    expect(first.planId).toMatch(/^plan-[0-9a-f]{10}$/)
    expect(first.planId).toBe(second.planId)
    expect(first.route).toBe('knowledge')
    expect(first.channels).toEqual(['knowledge'])
    expect(first.kbIds).toEqual(['kb-1'])
    expect(first.indexVersions).toEqual(['idx-7'])
    expect(first.retrieval.rrfK).toBe(60)
  })

  it('D-25 未确认：web=true 仍只建 knowledge 通道，不产生 web 补证', () => {
    const plan = createFixedPlan(
      {
        query: '冷链药品运输温度要求',
        kbIds: ['kb-1'],
        documentIds: [],
        indexVersions: ['idx-7'],
        web: true,
        rewrite: false,
        config: DEFAULT_RETRIEVAL_CONFIG,
        requirements: [],
        createdAt: '2026-11-23T00:00:00.000Z'
      },
      null
    )

    expect(plan.channels).toEqual(['knowledge'])
    expect(plan.route).toBe('knowledge')
  })

  it('寒暄走 direct，不进入检索', () => {
    expect(decideRoute('你好，在吗？', ['kb-1'])).toBe('direct')
    expect(decideRoute('冷链药品运输温度要求', ['kb-1'])).toBe('knowledge')
  })
})

describe('RAG-002 单 attempt 与守恒', () => {
  it('知识问答 attempts=1，BM25/Vector 不重复计 attempt', async () => {
    const { service, port } = createService()
    const outcome = await service.retrieve(makePlan(), signal)

    expect(outcome.attempts).toBe(1)
    expect(port.calls.map((call) => call.channel).sort()).toEqual(['bm25', 'vector'])
  })

  it('duplicate = candidateCount - recalled；recalled = kept + low_score + budget', async () => {
    const { service } = createService()
    const outcome = await service.retrieve(makePlan(), signal)

    expect(outcome.candidateCount).toBe(6)
    expect(outcome.recalled).toBe(3)
    expect(outcome.drops.duplicate).toBe(3)
    expect(outcome.recalled).toBe(outcome.kept + outcome.drops.low_score + outcome.drops.budget)
  })
})

describe('RAG-003 改写最多一次且不增加 attempt', () => {
  it('rewriteOnce 去掉口语前缀并返回新查询', () => {
    expect(rewriteOnce('请问冷链药品的运输温度要求是什么？')).toBe('冷链药品运输温度要求')
  })

  it('已规范化查询不再伪造成改写', () => {
    expect(rewriteOnce('冷链药品运输温度要求')).toBeNull()
  })

  it('改写后计划记录 rewrittenQuery，attempts 仍为 1', async () => {
    const { service } = createService()
    const rewritten = rewriteOnce('请问冷链药品的运输温度要求是什么？')
    const plan = createFixedPlan(
      {
        query: '请问冷链药品的运输温度要求是什么？',
        kbIds: ['kb-1'],
        documentIds: [],
        indexVersions: ['idx-7'],
        web: false,
        rewrite: true,
        config: DEFAULT_RETRIEVAL_CONFIG,
        requirements: [],
        createdAt: '2026-11-23T00:00:00.000Z'
      },
      rewritten
    )

    const outcome = await service.retrieve(plan, signal)

    expect(plan.rewrittenQuery).toBe('冷链药品运输温度要求')
    expect(outcome.attempts).toBe(1)
  })
})

describe('RAG-004 空召回', () => {
  it('没有候选时 gate=blocked，且不产生任何证据', async () => {
    const port = createPort([])
    const service = new RetrievalService(port, { nowMs: () => Date.parse('2026-11-23T00:00:00.000Z') })
    const outcome = await service.retrieve(makePlan(), signal)

    expect(outcome.candidateCount).toBe(0)
    expect(outcome.recalled).toBe(0)
    expect(outcome.kept).toBe(0)
    expect(outcome.evidence.items).toEqual([])
    expect(outcome.gate.status).toBe('blocked')
    expect(outcome.gate.reasonCodes).toContain('no_evidence')
  })

  it('空召回只查一次两通道，不追加第二轮', async () => {
    const port = createPort([])
    const service = new RetrievalService(port, { nowMs: () => 0 })
    await service.retrieve(makePlan(), signal)

    expect(port.calls).toHaveLength(2)
  })
})

describe('RAG-005 scope 边界', () => {
  it('已删除文档与其他 KB 的 chunk 不进入命中表', async () => {
    const { service } = createService()
    const outcome = await service.retrieve(makePlan(), signal)
    const documentIds = outcome.hits.map((hit) => hit.documentId)

    expect(documentIds).not.toContain('d3')
    expect(documentIds).not.toContain('d4')
    expect(outcome.hits.every((hit) => hit.indexVersionId === 'idx-7')).toBe(true)
  })

  it('BM25 SQL 同时带 active / revision / kb / indexVersion 过滤', () => {
    const statement = buildBm25Sql({
      query: '温度',
      kbIds: ['kb-1'],
      documentIds: ['d1'],
      indexVersions: ['idx-7'],
      limit: 20
    })

    expect(statement.sql).toContain('d.deleted_at IS NULL')
    expect(statement.sql).toContain('c.revision_id = d.active_revision_id')
    expect(statement.sql).toContain('c.knowledge_base_id = ANY($2::uuid[])')
    expect(statement.sql).toContain('c.index_version_id = ANY($3::uuid[])')
    expect(statement.sql).toContain('c.document_id = ANY($4::uuid[])')
    expect(statement.sql).toContain('pdb.parse($1')
    expect(statement.params).toEqual(['温度', ['kb-1'], ['idx-7'], ['d1'], 20])
  })

  it('向量 SQL 使用绑定 indexVersion 与余弦度量，并换算相似度', () => {
    const statement = buildVectorSql(
      { query: '温度', kbIds: ['kb-1'], documentIds: [], indexVersions: ['idx-7'], limit: 20 },
      [0.1, 0.2]
    )

    expect(statement.sql).toContain('c.embedding <=> $4::vector')
    expect(statement.sql).toContain('d.deleted_at IS NULL')
    expect(statement.sql).toContain('c.index_version_id = ANY($3::uuid[])')
    expect(cosineSimilarity(0.2)).toBeCloseTo(0.8, 6)
  })
})

describe('RAG-006 配置边界', () => {
  it('finalK 决定进入证据的上限', async () => {
    const { service } = createService()
    const outcome = await service.retrieve(makePlan({ finalK: 1 }), signal)

    expect(outcome.kept).toBe(1)
    expect(outcome.hits.filter((hit) => hit.kept)).toHaveLength(1)
  })

  it('阈值未启用时 low_score 恒为 0', async () => {
    const { service } = createService()
    const outcome = await service.retrieve(makePlan(), signal)

    expect(outcome.drops.low_score).toBe(0)
  })

  it('启用阈值后只淘汰真实低于阈值的候选', async () => {
    const { service } = createService()
    const outcome = await service.retrieve(makePlan({ lowScoreThreshold: 0.5 }), signal)

    expect(outcome.drops.low_score).toBe(1)
    expect(outcome.hits.find((hit) => hit.chunkId === 'c1')?.kept).toBe(false)
    expect(outcome.recalled).toBe(outcome.kept + outcome.drops.low_score + outcome.drops.budget)
  })

  it('计划快照保留 rrfK / 权重 / CE 开关，供 RunTrace 与回放使用', () => {
    const plan = makePlan({ bm25Weight: 0.7, vectorWeight: 0.3, ceEnabled: true })

    expect(plan.retrieval.bm25Weight).toBe(0.7)
    expect(plan.retrieval.vectorWeight).toBe(0.3)
    expect(plan.retrieval.ceEnabled).toBe(true)
  })
})

describe('RAG-007 引用映射', () => {
  it('合法引用映射到同 run 的 kept 证据，非法编号被标记', async () => {
    const { service } = createService()
    const outcome = await service.retrieve(makePlan(), signal)
    const { citations, citationErrors } = mapCitations(
      outcome.hits,
      '按规范，冷链药品运输温度应保持在 2-8 摄氏度[1]，超温需隔离[9]。'
    )

    const keptHit = outcome.hits.find((hit) => hit.kept && hit.n === 1)

    expect(citations).toHaveLength(1)
    expect(citations[0].chunkId).toBe(keptHit?.chunkId)
    expect(citations[0].revisionId).toBe(keptHit?.revisionId)
    expect(citations[0].indexVersionId).toBe(keptHit?.indexVersionId)
    expect(citationErrors).toEqual(['DANGLING_CITATION:[9]'])
  })

  it('未保留候选不能被引用', async () => {
    const { service } = createService()
    const outcome = await service.retrieve(makePlan({ finalK: 1 }), signal)
    const droppedNumber = outcome.hits.find((hit) => !hit.kept)?.n
    const { citations, citationErrors } = mapCitations(outcome.hits, `见[${droppedNumber}]`)

    expect(citations).toEqual([])
    expect(citationErrors).toHaveLength(1)
  })
})
