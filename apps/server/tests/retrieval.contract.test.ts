import { describe, expect, it } from 'vitest'
import { DEFAULT_RETRIEVAL_CONFIG } from '../src/modules/retrieval/retrieval.constants.js'
import { RetrievalService } from '../src/modules/retrieval/retrieval.service.js'
import type {
  Candidate,
  ChunkRow,
  FixedRetrievalPlan,
  RetrievalConfig
} from '../src/modules/retrieval/retrieval.types.js'
import { rerankCandidates } from '../src/modules/retrieval/reranker.js'
import { buildBm25Sql } from '../src/modules/retrieval/bm25-search.js'
import { buildVectorSql, cosineSimilarity } from '../src/modules/retrieval/vector-search.js'
import { createFixedPlan, decideRoute } from '../src/modules/query/fixed-plan.js'
import { KnowledgeQueryAnalysisService } from '../src/modules/retrieval/pipeline/query-understanding/knowledge-query-analysis.service.js'
import type { KnowledgeQueryAnalysis } from '../src/modules/retrieval/pipeline/query-understanding/knowledge-query-plan.types.js'
import { rewriteOnce } from '../src/modules/query/rewrite.service.js'
import { mapCitations } from '../src/modules/runs/internal/run-payload.js'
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

function makeCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    chunkId: 'c',
    documentId: 'd',
    revisionId: 'r',
    indexVersionId: 'idx-7',
    knowledgeBaseId: 'kb-1',
    documentName: 'doc.md',
    ext: 'md',
    page: null,
    section: null,
    content: '内容',
    documentRole: null,
    tags: [],
    bm25Score: 0.5,
    vectorScore: 0.5,
    rrfScore: 0.01,
    matchedBy: ['bm25'],
    ceScore: null,
    evidenceScore: 0,
    kept: false,
    drop: null,
    ...overrides
  }
}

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

  it('寒暄走 direct，不进入检索；hi 前缀的知识问题不被误判', () => {
    expect(decideRoute('你好，在吗？')).toBe('direct')
    expect(decideRoute('冷链药品运输温度要求')).toBe('knowledge')
    expect(decideRoute('highway 限速标准是多少')).toBe('knowledge')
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
  it('rewriteOnce 去掉口语前缀与疑问后缀，保留实词', () => {
    expect(rewriteOnce('请问冷链药品的运输温度要求是什么？')).toBe('冷链药品的运输温度要求')
  })

  it('不改写实词：目的/标的 不被破坏，无变化返回 null', () => {
    expect(rewriteOnce('项目的目的和标的说明')).toBeNull()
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

    expect(plan.rewrittenQuery).toBe('冷链药品的运输温度要求')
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

describe('RAG-002b 候选截断与守恒', () => {
  it('唯一候选数超过 limit 时，recalled 仍等于合并后唯一数，守恒成立', async () => {
    const rows: ChunkRow[] = []
    for (let index = 0; index < 20; index += 1) {
      rows.push({
        chunkId: `b${index}`,
        documentId: `db${index}`,
        revisionId: `rb${index}`,
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: `bm25-${index}.md`,
        ext: 'md',
        page: null,
        section: null,
        content: `关键词命中片段 ${index}`,
        documentRole: null,
        tags: [],
        bm25Score: 1 - index / 100,
        vectorDistance: null,
        deletedAt: null
      })
    }
    for (let index = 0; index < 20; index += 1) {
      rows.push({
        chunkId: `v${index}`,
        documentId: `dv${index}`,
        revisionId: `rv${index}`,
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: `vector-${index}.md`,
        ext: 'md',
        page: null,
        section: null,
        content: `语义命中片段 ${index}`,
        documentRole: null,
        tags: [],
        bm25Score: null,
        vectorDistance: index / 100,
        deletedAt: null
      })
    }

    const port = createPort(rows)
    const service = new RetrievalService(port, { nowMs: () => 0 })
    const outcome = await service.retrieve(makePlan({ finalK: 4 }), signal)

    expect(outcome.candidateCount).toBe(40)
    expect(outcome.recalled).toBe(40)
    expect(outcome.hits).toHaveLength(outcome.recalled)
    expect(outcome.recalled).toBe(outcome.kept + outcome.drops.low_score + outcome.drops.budget)
    expect(outcome.candidateLimit).toBe(24)
  })
})

describe('RAG-006b 阈值只作用于向量相似度', () => {
  it('纯 BM25 候选没有相似度，不被阈值淘汰', async () => {
    const rows: ChunkRow[] = [
      {
        chunkId: 'c-bm25',
        documentId: 'd-bm25',
        revisionId: 'r-bm25',
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: '仅关键词命中.md',
        ext: 'md',
        page: null,
        section: null,
        content: '只有关键词通道命中，没有向量分数。',
        documentRole: null,
        tags: [],
        bm25Score: 0.9,
        vectorDistance: null,
        deletedAt: null
      }
    ]

    const service = new RetrievalService(createPort(rows), { nowMs: () => 0 })
    const outcome = await service.retrieve(makePlan({ lowScoreThreshold: 0.99 }), signal)

    expect(outcome.drops.low_score).toBe(0)
    expect(outcome.kept).toBe(1)
  })
})

describe('RAG-007b 引用计数口径', () => {
  it('重复引用计多次 cites，唯一证据计一次，越界编号只进错误', async () => {
    const { service } = createService()
    const outcome = await service.retrieve(makePlan(), signal)
    const mapping = mapCitations(outcome.hits, '结论一[1]，补充[1]，错误编号[99]。')

    expect(mapping.markerCount).toBe(3)
    expect(mapping.validMarkerCount).toBe(2)
    expect(mapping.citations).toHaveLength(1)
    expect(mapping.citationErrors).toEqual(['DANGLING_CITATION:[99]'])
  })

  it('引用越出 run 绑定的 indexVersion 时被标记为越界', async () => {
    const { service } = createService()
    const outcome = await service.retrieve(makePlan(), signal)
    const mapping = mapCitations(outcome.hits, '结论[1]。', { indexVersions: ['idx-9'], documentIds: [] })

    expect(mapping.citations).toEqual([])
    expect(mapping.citationErrors).toEqual(['OUT_OF_SCOPE_CITATION:[1]'])
  })
})

describe('重排：CE 主导与排除词下沉（保留算法，provider 接线在 P5）', () => {
  it('有 CE 分时由模型分主导；无 CE 分时结构化编号覆盖优先', () => {
    const first = makeCandidate({ chunkId: 'a', content: 'GB-1234 规定的温度上限', documentName: 'A.md' })
    const second = makeCandidate({ chunkId: 'b', content: '未提及编号的温度说明', documentName: 'B.md' })

    const bySignal = rerankCandidates([second, first], {
      structuredTerms: ['GB-1234'],
      excludedTerms: [],
      ceScores: null
    })
    expect(bySignal.map((item) => item.chunkId)).toEqual(['a', 'b'])

    const byCe = rerankCandidates([second, first], {
      structuredTerms: ['GB-1234'],
      excludedTerms: [],
      ceScores: new Map([
        ['a', 0.2],
        ['b', 0.9]
      ])
    })
    expect(byCe.map((item) => item.chunkId)).toEqual(['b', 'a'])
  })

  it('命中排除词的片段下沉，但不被硬删除', () => {
    const excluded = makeCandidate({ chunkId: 'x', content: '本标准已作废，仅存档', documentName: 'X.md' })
    const valid = makeCandidate({ chunkId: 'y', content: '本标准现行有效', documentName: 'Y.md' })

    const ordered = rerankCandidates([excluded, valid], {
      structuredTerms: [],
      excludedTerms: ['作废'],
      ceScores: null
    })

    expect(ordered.map((item) => item.chunkId)).toEqual(['y', 'x'])
    expect(ordered).toHaveLength(2)
  })
})

describe('RET-011 上下文预算按 topK × targetChars 生效', () => {
  it('单块接近 targetChars 时仍能保留 topK 条，不会只留一条', async () => {
    const chars = 1000
    const rows: ChunkRow[] = []
    for (let index = 0; index < 9; index += 1) {
      rows.push({
        chunkId: `budget-${index}`,
        documentId: `dbudget-${index}`,
        revisionId: `rbudget-${index}`,
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: `budget-${index}.md`,
        ext: 'md',
        page: null,
        section: null,
        content: `片段${index}`.padEnd(chars, '字'),
        documentRole: null,
        tags: [],
        bm25Score: 1 - index / 100,
        vectorDistance: null,
        deletedAt: null
      })
    }

    const service = new RetrievalService(createPort(rows), { nowMs: () => 0 })
    const outcome = await service.retrieve(
      makePlan({ finalK: 9, targetChars: 1400 }, { requirements: [] }),
      signal
    )

    // 预算口径是 topK × targetChars（9 × 1400 = 12600），不是单个 targetChars。
    expect(outcome.kept).toBe(9)
    expect(outcome.drops.budget).toBe(0)
    expect(outcome.evidence.chars).toBeLessThanOrEqual(9 * 1400)
  })
})

describe('gate 与证据需求', () => {
  it('同名章节跨文档时，作用域词命中的文档排在前面', async () => {
    const section = '3 异常件验收标准'
    const rows: ChunkRow[] = [
      {
        chunkId: 'c-cold',
        documentId: 'd-cold',
        revisionId: 'r-cold',
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: 'F159-冷链物流园入库货物验收标准.pdf',
        ext: 'pdf',
        page: null,
        section,
        content: `${section}\n异常件验收分资料与实体两部分，实体抽检20%，申报提前量须满足2小时，否则复盘调账。`,
        documentRole: null,
        tags: [],
        bm25Score: 1.2,
        vectorDistance: 0.2,
        deletedAt: null
      },
      {
        chunkId: 'c-fresh',
        documentId: 'd-fresh',
        revisionId: 'r-fresh',
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: 'F174-华东生鲜供应链冷藏车验收标准.pdf',
        ext: 'pdf',
        page: null,
        section,
        content: `${section}\n异常件验收分资料与实体两部分，实体抽检10%，温度下限须满足12摄氏度，否则拒收登记。`,
        documentRole: null,
        tags: [],
        bm25Score: 1.4,
        vectorDistance: 0.1,
        deletedAt: null
      }
    ]

    const analysis: KnowledgeQueryAnalysis = {
      intent: 'hybrid',
      task: 'fact_lookup',
      requestedFields: ['验收标准'],
      intentReason: '',
      needsExactMatch: false,
      needsProcedure: false,
      searchPhrases: [],
      semanticQueries: [],
      requiredTerms: ['冷链物流园'],
      optionalTerms: [],
      excludedTerms: [],
      entities: [
        { kind: 'term', surface: '冷链物流园', canonicalForm: '冷链物流园' },
        { kind: 'term', surface: '异常件', canonicalForm: '异常件' },
        { kind: 'term', surface: '验收标准', canonicalForm: '验收标准' }
      ],
      constraints: []
    }
    const service = new RetrievalService(createPort(rows), { nowMs: () => 0 }, {
      analysis: new KnowledgeQueryAnalysisService(async () => JSON.stringify(analysis))
    })

    const outcome = await service.retrieve(
      createFixedPlan(
        {
          query: '冷链物流园异常件验收标准是什么',
          kbIds: ['kb-1'],
          documentIds: [],
          indexVersions: ['idx-7'],
          web: false,
          rewrite: false,
          config: DEFAULT_RETRIEVAL_CONFIG,
          requirements: [],
          createdAt: '2026-11-23T00:00:00.000Z'
        },
        null
      ),
      signal
    )

    const firstKept = outcome.hits.find((hit) => hit.kept)
    expect(firstKept?.doc).toContain('冷链物流园')
    expect(outcome.recalled).toBe(outcome.kept + outcome.drops.low_score + outcome.drops.budget)
  })

  it('查询分析抛错时降级到规则信号，检索仍返回完整 outcome', async () => {
    const service = new RetrievalService(createPort(CORPUS), { nowMs: () => 0 }, {
      analysis: new KnowledgeQueryAnalysisService(async () => {
        throw new Error('provider 502')
      })
    })

    const outcome = await service.retrieve(makePlan(), signal)

    expect(outcome.candidateCount).toBe(6)
    expect(outcome.recalled).toBe(3)
    expect(outcome.recalled).toBe(outcome.kept + outcome.drops.low_score + outcome.drops.budget)
    expect(outcome.hits).toHaveLength(outcome.recalled)
  })
})

describe('RET-008 向量分量纲', () => {
  it('对外 vec 是 0~1 相似度，与 lowScoreThreshold 同量纲', async () => {
    const rows: ChunkRow[] = [
      {
        chunkId: 'c-vec',
        documentId: 'd-vec',
        revisionId: 'r-vec',
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: '冷链药品运输规范.md',
        ext: 'md',
        page: null,
        section: '温度要求',
        content: '冷链药品运输温度应保持在 2-8 摄氏度。',
        documentRole: null,
        tags: [],
        bm25Score: null,
        vectorDistance: 0.1,
        deletedAt: null
      }
    ]
    const service = new RetrievalService(createPort(rows), { nowMs: () => 0 })

    const outcome = await service.retrieve(makePlan({ lowScoreThreshold: 0.5 }), signal)

    const hit = outcome.hits[0]
    expect(hit.vec).toBeCloseTo(0.9, 6)
    expect(hit.kept).toBe(true)
    expect(outcome.drops.low_score).toBe(0)
  })
})

describe('RET-009 scope 不删命中', () => {
  it('scope 收敛不减少 recalled，duplicate 仍只算跨路重复', async () => {
    const rows: ChunkRow[] = [
      {
        chunkId: 'c-in',
        documentId: 'd-in',
        revisionId: 'r-in',
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: 'F159-冷链物流园入库货物验收标准.pdf',
        ext: 'pdf',
        page: null,
        section: '3 异常件验收标准',
        content: '异常件验收分资料与实体两部分，实体抽检20%。',
        documentRole: null,
        tags: [],
        bm25Score: 0.9,
        vectorDistance: 0.3,
        deletedAt: null
      },
      {
        chunkId: 'c-out',
        documentId: 'd-out',
        revisionId: 'r-out',
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: 'F174-华东生鲜供应链冷藏车验收标准.pdf',
        ext: 'pdf',
        page: null,
        section: '2 异常件验收标准',
        content: '异常件验收分资料与实体两部分，实体抽检10%。',
        documentRole: null,
        tags: [],
        bm25Score: 1.5,
        vectorDistance: 0.1,
        deletedAt: null
      }
    ]
    const service = new RetrievalService(createPort(rows), { nowMs: () => 0 })

    const outcome = await service.retrieve(
      createFixedPlan(
        {
          query: 'F159 异常件验收标准',
          kbIds: ['kb-1'],
          documentIds: [],
          indexVersions: ['idx-7'],
          web: false,
          rewrite: false,
          config: DEFAULT_RETRIEVAL_CONFIG,
          requirements: [],
          createdAt: '2026-11-23T00:00:00.000Z'
        },
        null
      ),
      signal
    )

    expect(outcome.candidateCount).toBe(4)
    expect(outcome.recalled).toBe(2)
    expect(outcome.drops.duplicate).toBe(2)
  })
})

describe('RET-010 RRF 常数生效', () => {
  it('rrfK 改变融合分，而不是恒用 60', async () => {
    const rows: ChunkRow[] = [
      {
        chunkId: 'c-first',
        documentId: 'd-first',
        revisionId: 'r-first',
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: 'first.md',
        ext: 'md',
        page: null,
        section: null,
        content: '排第一的关键词片段',
        documentRole: null,
        tags: [],
        bm25Score: 2,
        vectorDistance: null,
        deletedAt: null
      },
      {
        chunkId: 'c-second',
        documentId: 'd-second',
        revisionId: 'r-second',
        indexVersionId: 'idx-7',
        knowledgeBaseId: 'kb-1',
        documentName: 'second.md',
        ext: 'md',
        page: null,
        section: null,
        content: '排第二的关键词片段',
        documentRole: null,
        tags: [],
        bm25Score: 1,
        vectorDistance: null,
        deletedAt: null
      }
    ]
    const run = async (rrfK: number) => {
      const service = new RetrievalService(createPort(rows), { nowMs: () => 0 })
      const outcome = await service.retrieve(makePlan({ rrfK }), signal)
      return outcome.hits[0]?.rrf
    }

    // RRF 贡献 = 1/(k+rank)：k 越小，第 1 名与第 2 名的差距越大。
    expect(await run(10)).toBeGreaterThan(await run(60) as number)
  })
})

describe('gate 与证据需求', () => {
  it('需求被覆盖时 pass；需求缺失时 degraded，且 gate 不触发任何补证', async () => {
    const { service, port } = createService()
    const base = {
      query: '冷链药品运输温度要求',
      kbIds: ['kb-1'],
      documentIds: [],
      indexVersions: ['idx-7'],
      web: false,
      rewrite: false,
      config: DEFAULT_RETRIEVAL_CONFIG,
      createdAt: '2026-11-23T00:00:00.000Z'
    }

    const covered = await service.retrieve(
      createFixedPlan({ ...base, requirements: [{ id: 'temp', terms: ['2-8'] }] }, null),
      signal
    )
    expect(covered.gate.status).toBe('pass')
    expect(covered.gate.coverage).toBe(100)

    const missing = await service.retrieve(
      createFixedPlan({ ...base, requirements: [{ id: 'missing-fact', terms: ['不存在的字段'] }] }, null),
      signal
    )

    expect(missing.gate.status).toBe('degraded')
    expect(missing.gate.missingRequirementIds).toEqual(['missing-fact'])
    expect(port.calls).toHaveLength(4)
  })
})
