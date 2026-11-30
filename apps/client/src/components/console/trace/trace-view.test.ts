import { describe, expect, it } from 'vitest'
import type { RunSummary } from '@kore/share-type'
import {
  TRACE_FILTERS,
  countByStatus,
  defaultTraceRunId,
  filterRows,
  formatPayload,
  formatStartedAt,
  evidenceHighlightTerms,
  highlightSegments,
  jsonTokens,
  metricMotionOf,
  modeLabelOf,
  parseTraceQuery,
  sortRowsNewestFirst,
  statusLabelOf,
  statusStyleOf,
  summarizeRow,
  summarizeTraceDetail,
} from './trace-view'

const fullSummary: RunSummary = {
  runId: 'run-1',
  conversationId: 'conv-1',
  mode: 'agentic',
  think: true,
  processKind: 'reasoning',
  status: 'run',
  query: '  链路追踪怎么看  ',
  narrativeVersion: 'narrative-v1',
  startedAt: '2026-11-26T10:00:00.000Z',
  model: 'qwen-max',
}

describe('TRACE-VIEW-001 开始时间兜底', () => {
  it('null / 空串 / 非法时间均显示「—」，不编造时间', () => {
    expect(formatStartedAt(null)).toBe('—')
    expect(formatStartedAt('')).toBe('—')
    expect(formatStartedAt('not-a-date')).toBe('—')
  })

  it('合法时间返回非占位的本地化文本', () => {
    expect(formatStartedAt('2026-11-26T10:00:00.000Z')).not.toBe('—')
  })
})

describe('TRACE-VIEW-002 状态文案与语气派生', () => {
  it('已知状态映射中文文案，未知状态原样透传，空值兜底「—」', () => {
    expect(statusLabelOf(null)).toBe('—')
    expect(statusLabelOf('')).toBe('—')
    expect(statusLabelOf('run')).toBe('运行中')
    expect(statusLabelOf('ok')).toBe('完成')
    expect(statusLabelOf('err')).toBe('失败')
    expect(statusLabelOf('stopped')).toBe('已停止')
    expect(statusLabelOf('queued')).toBe('queued')
  })

  it('圆点 / 检查器 chip 同源，不再各写一套状态表', () => {
    expect(statusStyleOf('run')).toMatchObject({ dot: 'bg-accent animate-[dotp_1.4s_infinite]', chipLabel: 'running' })
    expect(statusStyleOf('ok')).toMatchObject({ dot: 'bg-ok', chipLabel: 'ok' })
    expect(statusStyleOf('err').dot).toBe('bg-err')
    expect(statusStyleOf('error').dot).toBe('bg-err')
    expect(statusStyleOf('stopped').dot).toBe('bg-warn')
    expect(statusStyleOf('stopped').chipLabel).toBe('—')
    expect(statusStyleOf(null).dot).toBe('bg-idle')
    expect(statusStyleOf('queued').dot).toBe('bg-idle')
    expect(statusStyleOf('degraded')).toMatchObject({ dot: 'bg-warn', chipLabel: '降级' })
    expect(statusStyleOf('skipped')).toMatchObject({ dot: 'bg-idle', chipLabel: 'skipped' })
  })
})

describe('TRACE-VIEW-003 模式文案派生', () => {
  it('rag / agentic 映射标签，其余空值兜底「—」', () => {
    expect(modeLabelOf('rag')).toBe('RAG')
    expect(modeLabelOf('agentic')).toBe('Agentic')
    expect(modeLabelOf(null)).toBe('—')
    expect(modeLabelOf('')).toBe('—')
  })
})

describe('TRACE-VIEW-004 payload 序列化', () => {
  it('payload 为 null 时返回空串，不渲染空代码块', () => {
    expect(formatPayload(null)).toBe('')
  })

  it('对象按两空格缩进序列化为可读 JSON 文本', () => {
    const payload = { trace: { id: 't-1' }, hits: [1, 2] }
    expect(formatPayload(payload)).toBe(JSON.stringify(payload, null, 2))
    expect(() => JSON.parse(formatPayload(payload))).not.toThrow()
  })
})

describe('TRACE-VIEW-005 列表行映射', () => {
  it('透传真实字段并派生模式 / 状态 / 时间展示', () => {
    const row = summarizeRow(fullSummary)
    expect(row.runId).toBe('run-1')
    expect(row.query).toBe('链路追踪怎么看')
    expect(row.modeLabel).toBe('Agentic')
    expect(row.think).toBe(true)
    expect(row.status).toBe('run')
    expect(row.model).toBe('qwen-max')
    expect(row.timeLabel).not.toBe('—')
    expect(row.title).toBe('链路追踪怎么看')
    expect(row.searchText).toContain('运行中')
  })

  it('query / model 为空时兜底「—」，标题退回 runId，不编造展示值', () => {
    const row = summarizeRow({
      ...fullSummary,
      query: '   ',
      model: null,
      startedAt: null,
      mode: 'rag',
      status: 'err',
      think: false,
    })
    expect(row.query).toBe('—')
    expect(row.model).toBe('—')
    expect(row.timeLabel).toBe('—')
    expect(row.title).toBe('run-1')
    expect(row.modeLabel).toBe('RAG')
    expect(row.think).toBe(false)
  })
})

const fakePayload = {
  trace: {
    id: 'run-1',
    started: '2026-11-26T10:00:00.000Z',
    user: 'local-user',
    ws: 'Kore-Rag',
    model: 'qwen-max',
    q: '温度要求是多少',
    rewritten: '温度要求',
    stopEnum: 'sufficient_evidence',
    ans: '答案内容 [1]',
    tin: 120,
    tout: 80,
    ttft: 268,
    candidateCount: 32,
    recalled: 18,
    kept: 6,
    cites: 3,
    citedDocumentCount: 2,
    drops: { duplicate: 2, low_score: 1, budget: 4 },
    gate: { status: 'pass', coverage: null, scopeCoverage: null, factCoverage: null, matchedRequirementIds: [], missingRequirementIds: [], reasonCodes: [] },
  },
  retrieval: {
    topK: 9,
    candidateLimit: 50,
    candidateMultiplier: 6,
    bm25Weight: 1,
    vectorWeight: 1,
    rrfK: 60,
    attempts: [{ ms: 120, plan: { indexVersions: ['idx-1', 'idx-2'] } }],
  },
  stages: [
    {
      name: '检索',
      service: 'retriever',
      ms: 120,
      start: 0,
      status: 'ok',
      span: 'run-1-s01',
      params: { limit: 50 },
      input: { query: '温度' },
      output: { hits: 18 },
      error: null,
      subs: [
        {
          name: 'bm25',
          service: 'search',
          ms: 40,
          start: 0,
          status: 'ok',
          span: 'run-1-s01.1',
          params: {},
          input: {},
          output: {},
          error: null,
          subs: [],
        },
      ],
    },
    {
      name: '生成',
      service: 'llm',
      ms: 200,
      start: 120,
      status: 'ok',
      span: 'run-1-s02',
      params: {},
      input: {},
      output: {},
      error: null,
      subs: [],
    },
  ],
  hits: [
    { n: 1, doc: '手册.pdf', page: 3, section: '温度', bm25: 0.86, vec: 0.82, rrf: 0.72, ce: 0.91, kept: true, drop: null, matchedBy: ['bm25'] },
    { n: 2, doc: '规格.docx', page: null, section: null, bm25: 0.4, vec: 0.3, rrf: 0.2, ce: 0.1, kept: false, drop: 'low_score', matchedBy: ['vector'] },
  ],
  citations: [{ n: 1 }],
  error: null,
}

describe('TRACE-VIEW-007 列表筛选与计数', () => {
  const rows = [
    summarizeRow({ ...fullSummary, runId: 'run-a', status: 'ok', query: '温度' }),
    summarizeRow({ ...fullSummary, runId: 'run-b', status: 'err', query: '湿度' }),
    summarizeRow({ ...fullSummary, runId: 'run-c', status: 'run', query: '风速' }),
    summarizeRow({ ...fullSummary, runId: 'run-d', status: 'stopped', query: '气压' }),
  ]

  it('按状态分桶计数，all 为总数', () => {
    const counts = countByStatus(rows)
    expect(counts.all).toBe(4)
    expect(counts.ok).toBe(1)
    expect(counts.err).toBe(1)
    expect(counts.run).toBe(1)
    expect(counts.stopped).toBe(1)
  })

  it('筛选按钮键与文案齐备', () => {
    expect(TRACE_FILTERS.map((f) => f.key)).toEqual(['all', 'ok', 'err', 'run', 'stopped'])
  })

  it('按状态筛选；query 同时匹配 runId 与问题，忽略大小写', () => {
    expect(filterRows(rows, 'ok', '').map((r) => r.runId)).toEqual(['run-a'])
    expect(filterRows(rows, 'all', 'RUN-B').map((r) => r.runId)).toEqual(['run-b'])
    expect(filterRows(rows, 'all', '湿度').map((r) => r.runId)).toEqual(['run-b'])
    expect(filterRows(rows, 'all', '不存在')).toEqual([])
  })
})

describe('TRACE-VIEW-014 语义标题与多条件检索', () => {
  const rows = [
    summarizeRow({
      ...fullSummary,
      runId: 'run-queue-8',
      status: 'ok',
      query: '偏差发生后的首次处置时限是多少？',
      model: 'deepseek-flash',
    }),
    summarizeRow({
      ...fullSummary,
      runId: 'run-queue-9',
      status: 'err',
      query: '偏差发生后的首次处置时限是多少？',
      model: 'deepseek-flash',
    }),
    summarizeRow({
      ...fullSummary,
      runId: 'run-eval-12',
      status: 'ok',
      query: '谁可以删除已归档的会话？',
      model: 'qwen-max',
      conversationId: 'conv-eval',
    }),
  ]

  it('行标题在映射时一次定型：真实问题优先，无问题退回 runId', () => {
    expect(rows.map((row) => row.title)).toEqual([
      '偏差发生后的首次处置时限是多少？',
      '偏差发生后的首次处置时限是多少？',
      '谁可以删除已归档的会话？',
    ])
    const blank = summarizeRow({ ...fullSummary, runId: 'run-blank', query: '   ' })
    expect(blank.title).toBe('run-blank')
  })

  it('空格分词为 AND；支持 status / mode / model / id / conv 限定', () => {
    expect(filterRows(rows, 'all', '处置 时限').map((r) => r.runId)).toEqual(['run-queue-8', 'run-queue-9'])
    expect(filterRows(rows, 'all', 'status:err').map((r) => r.runId)).toEqual(['run-queue-9'])
    expect(filterRows(rows, 'all', 'status:ok model:qwen').map((r) => r.runId)).toEqual(['run-eval-12'])
    expect(filterRows(rows, 'all', 'mode:agentic').map((r) => r.runId)).toHaveLength(3)
    expect(filterRows(rows, 'all', 'id:queue').map((r) => r.runId)).toEqual(['run-queue-8', 'run-queue-9'])
    expect(filterRows(rows, 'all', 'conv:conv-eval').map((r) => r.runId)).toEqual(['run-eval-12'])
  })

  it('解析结果保留自由词与限定条件；无法识别的限定退回自由词', () => {
    expect(parseTraceQuery('处置 status:ok unknown:x')).toEqual({
      terms: ['处置', 'unknown:x'],
      filters: [{ key: 'status', value: 'ok' }],
      unknown: ['unknown:x'],
    })
    expect(parseTraceQuery('   ')).toEqual({ terms: [], filters: [], unknown: [] })
  })

  it('列表加载后默认选中第一条；空列表不选中', () => {
    expect(defaultTraceRunId(rows)).toBe('run-queue-8')
    expect(defaultTraceRunId([])).toBeNull()
  })

  it('带评测上下文时只认同问题 run；未命中不退回第一条', () => {
    expect(defaultTraceRunId(rows, '谁可以删除已归档的会话？')).toBe('run-eval-12')
    expect(defaultTraceRunId(rows, '  偏差发生后的首次处置时限是多少？  ')).toBe('run-queue-8')
    expect(defaultTraceRunId(rows, '库里没有的问题')).toBeNull()
    expect(defaultTraceRunId([], '任何问题')).toBeNull()
  })

  it('评测上下文带 runId 时精确选中该 run，不被同问题的新 run 抢走', () => {
    expect(defaultTraceRunId(rows, '偏差发生后的首次处置时限是多少？', 'run-queue-9')).toBe('run-queue-9')
  })

  it('runId 不在列表时返回 null，不退回同问题 run', () => {
    expect(defaultTraceRunId(rows, '偏差发生后的首次处置时限是多少？', 'run-missing')).toBeNull()
  })
})

describe('TRACE-VIEW-016 命中分数条按列归一', () => {
  it('RRF 真实量级（0.016）按本列最大值归一，不被压成 2% 或溢出', () => {
    const payload = {
      ...fakePayload,
      hits: [
        { n: 1, doc: 'a.md', page: 1, section: 's', bm25: 0.86, vec: 0.82, rrf: 0.0164, ce: 0.91, kept: true, drop: null, matchedBy: [] },
        { n: 2, doc: 'b.md', page: 1, section: 's', bm25: 0.43, vec: 0.41, rrf: 0.0082, ce: 0.45, kept: true, drop: null, matchedBy: [] },
      ],
    }
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload })
    const rrf = detail.hits.map((hit) => hit.scores[2].pct)
    expect(rrf).toEqual([100, 50])
  })

  it('BM25 原始分可大于 1，条宽封顶 100%，不溢出容器', () => {
    const payload = {
      ...fakePayload,
      hits: [
        { n: 1, doc: 'a.md', page: 1, section: 's', bm25: 12.4, vec: 0.9, rrf: 0.02, ce: 0.8, kept: true, drop: null, matchedBy: [] },
        { n: 2, doc: 'b.md', page: 1, section: 's', bm25: 6.2, vec: 0.45, rrf: 0.01, ce: 0.4, kept: true, drop: null, matchedBy: [] },
      ],
    }
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload })
    expect(detail.hits.map((hit) => hit.scores[0].pct)).toEqual([100, 50])
  })

  it('本列全为空时条宽为 null，不补 0', () => {
    const payload = {
      ...fakePayload,
      hits: [
        { n: 1, doc: 'a.md', page: 1, section: 's', bm25: null, vec: null, rrf: 0.02, ce: null, kept: true, drop: null, matchedBy: [] },
      ],
    }
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload })
    expect(detail.hits[0].scores.map((score) => score.pct)).toEqual([null, null, 100, null])
    expect(detail.hits[0].scores[0].value).toBeNull()
  })
})

describe('TRACE-VIEW-017 列表按开始时间倒序', () => {
  const at = (runId: string, startedAt: string | null) =>
    summarizeRow({ ...fullSummary, runId, query: runId, startedAt })

  it('新 run 在前，与基准的 unshift 语义一致', () => {
    const rows = [
      at('run-old', '2026-11-26T09:00:00.000Z'),
      at('run-new', '2026-11-26T11:00:00.000Z'),
      at('run-mid', '2026-11-26T10:00:00.000Z'),
    ]

    expect(sortRowsNewestFirst(rows).map((row) => row.runId)).toEqual(['run-new', 'run-mid', 'run-old'])
  })

  it('没有开始时间的行排最后，不参与倒序也不被丢弃', () => {
    const rows = [
      at('run-null', null),
      at('run-old', '2026-11-26T09:00:00.000Z'),
      at('run-new', '2026-11-26T11:00:00.000Z'),
    ]

    expect(sortRowsNewestFirst(rows).map((row) => row.runId)).toEqual(['run-new', 'run-old', 'run-null'])
  })

  it('时间相同的行保持服务端返回顺序，排序稳定', () => {
    const rows = [at('run-a', '2026-11-26T10:00:00.000Z'), at('run-b', '2026-11-26T10:00:00.000Z')]

    expect(sortRowsNewestFirst(rows).map((row) => row.runId)).toEqual(['run-a', 'run-b'])
  })
})

describe('TRACE-VIEW-015 指标动效目标值', () => {
  it('完成态返回可滚动的数值与格式化方式；运行中与无数据不启动滚动', () => {
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload: fakePayload })
    const [total, ttft, tokens, recall, cite] = detail.metrics
    expect(metricMotionOf(total, 'ok')).toMatchObject({ target: 320, format: 's2' })
    expect(metricMotionOf(ttft, 'ok')).toMatchObject({ target: 268, format: 'ms' })
    expect(metricMotionOf(tokens, 'ok')).toMatchObject({ target: 200, format: 'int' })
    expect(metricMotionOf(recall, 'ok')).toMatchObject({ target: 18, format: 'pair', suffix: '6' })
    expect(metricMotionOf(cite, 'ok')).toMatchObject({ target: 3, format: 'cite' })
    expect(metricMotionOf(total, 'run')).toBeNull()
    expect(metricMotionOf({ ...total, value: '—' }, 'ok')).toBeNull()
  })
})

describe('TRACE-VIEW-008 详情头与五项指标', () => {
  it('派生头部字段，空值字段兜底不编造', () => {
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload: fakePayload })
    expect(detail.runId).toBe('run-1')
    expect(detail.status).toBe('ok')
    expect(detail.startedLabel).not.toBe('—')
    expect(detail.model).toBe('qwen-max')
    expect(detail.stopLabel).toBe('证据充分')
    expect(detail.question).toBe('温度要求是多少')
    expect(detail.rewritten).toBe('温度要求')
  })

  it('五项指标取真实 trace 字段，占比与子文案派生', () => {
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload: fakePayload })
    const [total, ttft, tokens, recall, cite] = detail.metrics
    expect(total.label).toBe('总耗时')
    expect(total.value).toBe('0.32s')
    expect(total.sub).toBe('2 / 2 阶段完成')
    expect(ttft.value).toBe('268ms')
    expect(ttft.sub).toContain('占')
    expect(tokens.value).toBe('200')
    expect(tokens.sub).toBe('120 in / 80 out')
    expect(recall.value).toBe('18 → 6')
    expect(recall.sub).toBe('保留率 33%')
    expect(cite.value).toBe('3 处')
    expect(cite.sub).toBe('覆盖 2 篇文档')
  })
})

describe('TRACE-VIEW-019 检索明细取真实字段', () => {
  it('检索耗时、通道命中、候选上限与丢弃构成全部来自 payload', () => {
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload: fakePayload })
    const rows = Object.fromEntries(detail.retrievalRows.map((row) => [row.k, row.v]))

    expect(rows['检索耗时']).toBe('120ms')
    expect(rows['候选上限']).toBe('50 条')
    expect(rows['候选倍率']).toBe('×6')
    expect(rows['返回 TopK']).toBe('9 条')
    expect(rows['BM25 权重']).toBe('1')
    expect(rows['向量权重']).toBe('1')
    expect(rows['RRF k']).toBe('60')
    expect(rows['BM25 命中']).toBe('1 条')
    expect(rows['向量命中']).toBe('1 条')
    expect(rows['去重']).toBe('2 条')
    expect(rows['低分淘汰']).toBe('1 条')
    expect(rows['预算淘汰']).toBe('4 条')
    expect(rows['证据门禁']).toBe('pass')
  })

  it('后端未采集的字段显示「—」，不用 0 补齐', () => {
    const detail = summarizeTraceDetail('run-1', {
      status: 'ok',
      payload: { ...fakePayload, retrieval: null },
    })
    const rows = Object.fromEntries(detail.retrievalRows.map((row) => [row.k, row.v]))

    expect(rows['检索耗时']).toBe('—')
    expect(rows['候选上限']).toBe('—')
    expect(rows['候选倍率']).toBe('—')
    expect(rows['返回 TopK']).toBe('—')
    expect(rows['RRF k']).toBe('—')
    expect(rows['BM25 命中']).toBe('—')
    expect(rows['向量命中']).toBe('—')
    expect(rows['证据门禁']).toBe('pass')
  })

  it('direct 运行没有 attempt 时不把通道命中写成 0 条', () => {
    const detail = summarizeTraceDetail('run-1', {
      status: 'ok',
      payload: {
        ...fakePayload,
        retrieval: {
          topK: 9,
          candidateLimit: null,
          candidateMultiplier: 6,
          bm25Weight: 1,
          vectorWeight: 1,
          rrfK: 60,
          attempts: [],
        },
        hits: [],
      },
    })
    const rows = Object.fromEntries(detail.retrievalRows.map((row) => [row.k, row.v]))

    expect(rows['BM25 命中']).toBe('—')
    expect(rows['向量命中']).toBe('—')
    expect(rows['检索耗时']).toBe('—')
  })

  it('已执行检索但空召回时保留真实 0 条', () => {
    const detail = summarizeTraceDetail('run-1', {
      status: 'ok',
      payload: { ...fakePayload, retrieval: { ...fakePayload.retrieval, attempts: [{ ms: 33 }] }, hits: [] },
    })
    const rows = Object.fromEntries(detail.retrievalRows.map((row) => [row.k, row.v]))

    expect(rows['检索耗时']).toBe('33ms')
    expect(rows['BM25 命中']).toBe('0 条')
    expect(rows['向量命中']).toBe('0 条')
  })

  it('drops 与 gate 缺失时同样显示「—」，不用 0 或 pass 补齐', () => {
    const detail = summarizeTraceDetail('run-1', {
      status: 'ok',
      payload: {
        ...fakePayload,
        trace: { ...fakePayload.trace, drops: null, gate: null },
        retrieval: null,
      },
    })
    const rows = Object.fromEntries(detail.retrievalRows.map((row) => [row.k, row.v]))

    expect(rows['去重']).toBe('—')
    expect(rows['低分淘汰']).toBe('—')
    expect(rows['预算淘汰']).toBe('—')
    expect(rows['证据门禁']).toBe('—')
  })
})

describe('TRACE-VIEW-020 证据定位高亮', () => {
  it('只切分真实命中的确定性字段，不做同义词或模糊推断', () => {
    const segments = highlightSegments('首次处置时限为 4 小时，复核人 regional_manager。', [
      '4 小时',
      'regional_manager',
      '',
    ])

    expect(segments.map((seg) => seg.text)).toEqual([
      '首次处置时限为 ',
      '4 小时',
      '，复核人 ',
      'regional_manager',
      '。',
    ])
    expect(segments.map((seg) => seg.hit)).toEqual([false, true, false, true, false])
  })

  it('没有可用关键词时整段原样返回，不插入空高亮', () => {
    const segments = highlightSegments('普通正文', ['', '   '])
    expect(segments).toEqual([{ text: '普通正文', hit: false }])
  })

  it('只高亮带单位的阈值与三位以上裸数字，跳过序号、日期与年份噪声', () => {
    const terms = evidenceHighlightTerms('v1.1 2026-09-08 弃用保留期由 3 个月延长为 6 个月，6 个月后返回 410。', [])

    expect(terms).toContain('3 个月')
    expect(terms).toContain('6 个月')
    expect(terms).toContain('410')
    expect(terms).not.toContain('1.1')
    expect(terms).not.toContain('2026')
    expect(terms).not.toContain('09')
  })

  it('带空格的中文日期同样被剔除，不把年份当阈值高亮', () => {
    const terms = evidenceHighlightTerms('自 2026 年 9 月 8 日起，保留期由 3 个月延长为 6 个月。', [])

    expect(terms).toContain('3 个月')
    expect(terms).toContain('6 个月')
    expect(terms).not.toContain('2026')
  })
})

describe('TRACE-VIEW-009 时间线阶段与子步骤', () => {
  it('拍平顶层阶段与子步骤，条形位置/宽度相对总耗时', () => {
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload: fakePayload })
    expect(detail.stageCount).toBe(2)
    expect(detail.subCount).toBe(1)
    expect(detail.stages).toHaveLength(3)
    const [top, sub, gen] = detail.stages
    expect(top.level).toBe(0)
    expect(top.name).toBe('检索')
    expect(top.msLabel).toBe('120ms')
    expect(top.leftPct).toBe(0)
    expect(top.widthPct).toBeCloseTo(37.5, 1)
    expect(sub.level).toBe(1)
    expect(sub.name).toBe('bm25')
    expect(gen.leftPct).toBeCloseTo(37.5, 1)
    expect(gen.widthPct).toBeCloseTo(62.5, 1)
  })

  it('耗时为空的阶段显示「—」，不补零', () => {
    const payload = {
      ...fakePayload,
      stages: [{ name: '待执行', service: 'queue', ms: null, start: null, status: 'skipped', span: 's1', params: {}, input: {}, output: {}, error: null, subs: [] }],
    }
    const detail = summarizeTraceDetail('run-1', { status: 'run', payload })
    expect(detail.stages[0].msLabel).toBe('—')
    expect(detail.stages[0].widthPct).toBeNull()
  })
})

describe('TRACE-VIEW-010 漏斗与命中表', () => {
  it('漏斗四格取候选/融合/保留/引用，单位与占比派生', () => {
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload: fakePayload })
    expect(detail.funnel.map((f) => f.label)).toEqual(['候选', '融合', '重排保留', '引用'])
    expect(detail.funnel[0].value).toBe('32')
    expect(detail.funnel[0].unit).toBe('条')
    expect(detail.funnel[2].value).toBe('6')
    expect(detail.funnel[3].value).toBe('3')
    expect(detail.funnel[3].unit).toBe('处')
  })

  it('命中行透传文档与分数，丢弃行带 drop 标记；分数空值兜底', () => {
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload: fakePayload })
    expect(detail.hits).toHaveLength(2)
    const [kept, dropped] = detail.hits
    expect(kept.doc).toBe('手册.pdf')
    expect(kept.kept).toBe(true)
    expect(kept.drop).toBeNull()
    expect(kept.scores[0].value).toBe(0.86)
    // 条宽按本列最大值归一：fixture 中 0.86 是该列最高分。
    expect(kept.scores[0].pct).toBe(100)
    expect(dropped.scores[0].pct).toBe(47)
    expect(dropped.kept).toBe(false)
    expect(dropped.drop).toBe('low_score')
  })
})

describe('TRACE-VIEW-011 答案区块与诚实空态', () => {
  it('答案、引用数与保留证据数取真实字段', () => {
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload: fakePayload })
    expect(detail.answer).toBe('答案内容 [1]')
    expect(detail.answerEmpty).toBe(false)
    expect(detail.answerNote).toBe('grounded')
    expect(detail.citedCount).toBe(3)
    expect(detail.keptEvidence).toBe(6)
  })

  it('payload 为 null 时全区块空态，不伪造指标/片段/答案', () => {
    const detail = summarizeTraceDetail('run-1', { status: null, payload: null })
    expect(detail.hasData).toBe(false)
    expect(detail.stages).toEqual([])
    expect(detail.hits).toEqual([])
    expect(detail.hitsEmpty).toBe(true)
    expect(detail.answerEmpty).toBe(true)
    expect(detail.metrics.every((m) => m.value === '—')).toBe(true)
    expect(detail.inspSlots).toEqual([])
  })

  it('失败运行的命中空态说明与状态对应', () => {
    const detail = summarizeTraceDetail('run-1', { status: 'err', payload: { ...fakePayload, hits: [] } })
    expect(detail.hitsEmpty).toBe(true)
    expect(detail.hitsEmptyReason).toBe('检索阶段失败，没有产生片段')
  })

  it('答案结论只读真实 gate，不由“答案非空”推断', () => {
    const withGate = (status: string) =>
      summarizeTraceDetail('run-1', {
        status: 'ok',
        payload: { ...fakePayload, trace: { ...fakePayload.trace, gate: { ...fakePayload.trace.gate, status } } },
      })

    expect(withGate('degraded').answerNote).toBe('证据降级')
    expect(withGate('blocked').answerNote).toBe('证据阻断')
    expect(withGate('unknown').answerNote).toBe('—')

    const noGate = summarizeTraceDetail('run-1', {
      status: 'ok',
      payload: { ...fakePayload, trace: { ...fakePayload.trace, gate: null } },
    })
    expect(noGate.answerNote).toBe('—')
  })

  it('零召回显示空召回，不产生 NaN 保留率', () => {
    const detail = summarizeTraceDetail('run-1', {
      status: 'ok',
      payload: { ...fakePayload, trace: { ...fakePayload.trace, recalled: 0, kept: 0 } },
    })
    const recall = detail.metrics.find((metric) => metric.key === 'recall')
    expect(recall?.sub).toBe('空召回')
    expect(recall?.sub).not.toContain('NaN')
  })

  it('候选数缺失时保持 —，不用召回数顶替', () => {
    const detail = summarizeTraceDetail('run-1', {
      status: 'ok',
      payload: { ...fakePayload, trace: { ...fakePayload.trace, candidateCount: null } },
    })
    const candidate = detail.funnel.find((cell) => cell.key === 'candidate')
    expect(candidate?.value).toBe('—')
    expect(candidate?.ratio).toBeNull()
  })

  it('单侧 token 缺失时总数保持 —，不把缺失当 0', () => {
    const detail = summarizeTraceDetail('run-1', {
      status: 'ok',
      payload: { ...fakePayload, trace: { ...fakePayload.trace, tout: null } },
    })
    const tokens = detail.metrics.find((metric) => metric.key === 'tokens')
    expect(tokens?.value).toBe('—')
    expect(tokens?.sub).toBe('120 in / — out')
  })
})

describe('TRACE-VIEW-012 检查器 span 详情', () => {
  it('默认对应首个阶段：时序行、参数/输入/输出与载荷 JSON', () => {
    const detail = summarizeTraceDetail('run-1', { status: 'ok', payload: fakePayload })
    expect(detail.inspSlots).toHaveLength(3)
    const [first] = detail.inspSlots
    expect(first.name).toBe('检索')
    expect(first.insp.spanId).toBe('run-1-s01')
    expect(detail.stages[0].spanId).toBe('run-1-s01')
    const rows = Object.fromEntries(first.insp.rows.map((r) => [r.k, r.v]))
    expect(rows['开始']).toBe('+0ms')
    expect(rows['耗时']).toBe('120ms')
    expect(rows['service']).toBe('retriever')
    expect(first.insp.params[0]).toMatchObject({ k: 'limit', v: '50' })
    expect(first.insp.input[0]).toMatchObject({ k: 'query', v: '温度' })
    expect(first.insp.output[0]).toMatchObject({ k: 'hits', v: '18' })
    expect(() => JSON.parse(first.insp.payloadText)).not.toThrow()
  })

  it('span 带错误时检查器派生 code / message；顶层 error 进入详情错误条', () => {
    const topLevelError = { code: 'RETRIEVAL_TIMEOUT', message: '检索阶段失败', stage: 'retrieve', details: null, requestId: null, spanId: null }
    const payload = {
      ...fakePayload,
      error: topLevelError,
      stages: [
        { name: '检索', service: 'retriever', ms: 0, start: 0, status: 'error', span: 's1', params: {}, input: {}, output: {}, error: topLevelError, subs: [] },
      ],
    }
    const detail = summarizeTraceDetail('run-1', { status: 'err', payload })
    expect(detail.error).toMatchObject({ code: 'RETRIEVAL_TIMEOUT', message: '检索阶段失败' })
    expect(detail.inspSlots[0].insp.error).toMatchObject({ code: 'RETRIEVAL_TIMEOUT', message: '检索阶段失败' })
  })
})

describe('TRACE-VIEW-013 JSON 语法分词', () => {
  it('区分 key / string / number / literal，普通文本原样保留', () => {
    const tokens = jsonTokens('{"limit": 50, "ok": true, "ratio": 0.86, "doc": "手册.pdf"}')
    const kinds = tokens.map((t) => t.kind)
    expect(kinds).toContain('key')
    expect(kinds).toContain('str')
    expect(kinds).toContain('num')
    expect(kinds).toContain('lit')
    const joined = tokens.map((t) => t.text).join('')
    expect(joined).toBe('{"limit": 50, "ok": true, "ratio": 0.86, "doc": "手册.pdf"}')
  })
})

describe('TRACE-VIEW-018 证据原文分数优先级', () => {
  const withScores = (ce: number | null, rrf: number | null) => ({
    ...fakePayload,
    hits: [{ ...fakePayload.hits[0], ce, rrf }],
  })

  it('优先 CE；无 CE 用 RRF；都没有为 null', () => {
    expect(summarizeTraceDetail('run-1', { status: 'ok', payload: withScores(0.91, 0.02) }).hits[0].score).toBe(0.91)
    expect(summarizeTraceDetail('run-1', { status: 'ok', payload: withScores(null, 0.02) }).hits[0].score).toBe(0.02)
    expect(summarizeTraceDetail('run-1', { status: 'ok', payload: withScores(null, null) }).hits[0].score).toBeNull()
  })

  it('CE 为 0 时不被 RRF 顶替', () => {
    expect(summarizeTraceDetail('run-1', { status: 'ok', payload: withScores(0, 0.02) }).hits[0].score).toBe(0)
  })
})
