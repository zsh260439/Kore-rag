import {
  PLACEHOLDER,
  STOP_LABELS,
  asArray,
  asNumber,
  asRecord,
  asString,
  formatPayload,
  formatStartedAt,
  nf,
  msText,
} from './trace-model'
import type {
  FunnelCellModel,
  HitRowModel,
  HitScoreModel,
  InspSlot,
  MetricModel,
  MetricMotion,
  RetrievalRowModel,
  ShareSegment,
  TimelineSpanModel,
  TraceDetailInput,
  TraceDetailModel,
} from './trace-detail-types'
import { buildInsp } from './trace-inspector'

function stageMs(stage: Record<string, unknown>): number {
  return asNumber(stage.ms) ?? 0
}

/** 答案结论只认真实 gate 状态；无答案与无门禁数据分别如实表达，不由“答案非空”推断。 */
function answerNoteOf(status: string | null, answer: string, gateStatus: string | null): string {
  if (status === 'err') return '未生成'
  if (status === 'stopped') return '已中止'
  if (status !== 'ok') return '等待检索'
  if (answer === '') return '未生成'
  switch (gateStatus) {
    case 'pass':
      return 'grounded'
    case 'degraded':
      return '证据降级'
    case 'blocked':
      return '证据阻断'
    default:
      return PLACEHOLDER
  }
}

/** 指标滚动只作用于已完成且有真实数值的运行；运行中保持原值，不每拍归零。 */
export function metricMotionOf(metric: MetricModel, status: string | null): MetricMotion | null {
  if (status !== 'ok' || metric.target === null || metric.value === PLACEHOLDER) return null
  return { target: metric.target, format: metric.format, suffix: metric.suffix }
}

function emptyDetail(runId: string, status: string | null): TraceDetailModel {
  return {
    runId,
    status,
    startedLabel: PLACEHOLDER,
    model: PLACEHOLDER,
    stopLabel: null,
    question: '',
    rewritten: null,
    metrics: [],
    share: [],
    stages: [],
    stageCount: 0,
    subCount: 0,
    funnel: [],
    retrievalRows: [],
    hits: [],
    hitsEmpty: true,
    hitsEmptyReason: '没有命中片段',
    answer: '',
    answerEmpty: true,
    answerNote: '等待检索',
    citedCount: null,
    keptEvidence: 0,
    inspSlots: [],
    payloadText: '',
    hasData: false,
    error: null,
  }
}

/** 详情全量映射：从真实 payload 派生展示模型；缺字段一律兜底，不补造数值。 */
export function summarizeTraceDetail(runId: string, detail: TraceDetailInput): TraceDetailModel {
  const payload = detail.payload
  if (payload === null) return emptyDetail(runId, detail.status)

  const trace = asRecord(payload.trace) ?? {}
  const stagesRaw = asArray(payload.stages)
  const hitsRaw = asArray(payload.hits)
  const errorRecord = asRecord(payload.error)

  const totalMs = stagesRaw.reduce<number>((sum, raw) => sum + stageMs(asRecord(raw) ?? {}), 0)

  /* 时间线：顶层阶段 + 子步骤拍平，条形位置/宽度相对总耗时。 */
  const stages: TimelineSpanModel[] = []
  const inspSlots: InspSlot[] = []
  let cumulative = 0
  let subCount = 0

  stagesRaw.forEach((raw, i) => {
    const stage = asRecord(raw)
    if (!stage) return
    const ms = asNumber(stage.ms)
    // start 透传真实值；只有条形定位允许用累计值兜底，tooltip 必须显示真实缺失。
    const start = asNumber(stage.start)
    const startForBar = start ?? cumulative
    const ratio = totalMs > 0 && ms !== null ? ms / totalMs : null
    stages.push({
      key: String(i),
      level: 0,
      name: asString(stage.name) ?? PLACEHOLDER,
      spanId: asString(stage.span),
      service: asString(stage.service),
      ms,
      start,
      status: typeof stage.status === 'string' ? stage.status : null,
      leftPct: totalMs > 0 ? (startForBar / totalMs) * 100 : null,
      widthPct: ratio === null ? null : Math.max(ratio * 100, ms !== null && ms > 0 ? 1.6 : 0),
      msLabel: msText(ms),
      hi: ratio !== null && ratio > 0.28,
    })
    inspSlots.push({
      key: String(i),
      level: 0,
      name: asString(stage.name) ?? PLACEHOLDER,
      insp: buildInsp(stage, runId, totalMs),
    })

    const subs = asArray(stage.subs)
    subCount += subs.length
    subs.forEach((subRaw, j) => {
      const sub = asRecord(subRaw)
      if (!sub) return
      const subMs = asNumber(sub.ms)
      const subStart = asNumber(sub.start)
      const subStartForBar = subStart ?? startForBar
      const subRatio = totalMs > 0 && subMs !== null ? subMs / totalMs : null
      stages.push({
        key: `${i}.${j}`,
        level: 1,
        name: asString(sub.name) ?? PLACEHOLDER,
        spanId: asString(sub.span),
        service: asString(sub.service),
        ms: subMs,
        start: subStart,
        status: typeof sub.status === 'string' ? sub.status : null,
        leftPct: totalMs > 0 ? (subStartForBar / totalMs) * 100 : null,
        widthPct: subRatio === null ? null : Math.max(subRatio * 100, subMs !== null && subMs > 0 ? 1 : 0),
        msLabel: msText(subMs),
        hi: subRatio !== null && subRatio > 0.28,
      })
      inspSlots.push({
        key: `${i}.${j}`,
        level: 1,
        name: asString(sub.name) ?? PLACEHOLDER,
        insp: buildInsp(sub, runId, totalMs),
      })
    })
    cumulative += ms ?? 0
  })

  /* 指标条：五项全部取自 trace 真实字段。 */
  const ttft = asNumber(trace.ttft)
  const tin = asNumber(trace.tin)
  const tout = asNumber(trace.tout)
  const recalled = asNumber(trace.recalled)
  const kept = asNumber(trace.kept)
  const cites = asNumber(trace.cites)
  const citedDocs = asNumber(trace.citedDocumentCount)
  const doneCount = stagesRaw.filter((raw) => stageMs(asRecord(raw) ?? {}) > 0).length

  const metrics: MetricModel[] = [
    {
      key: 'total',
      label: '总耗时',
      value: totalMs > 0 ? `${(totalMs / 1000).toFixed(2)}s` : PLACEHOLDER,
      sub: stagesRaw.length ? `${doneCount} / ${stagesRaw.length} 阶段完成` : PLACEHOLDER,
      ratio: totalMs > 0 ? 1 : null,
      target: totalMs > 0 ? totalMs : null,
      format: 's2',
      suffix: null,
    },
    {
      key: 'ttft',
      label: '首 token',
      value: msText(ttft),
      sub:
        ttft !== null && totalMs > 0
          ? `占 ${((ttft / totalMs) * 100).toFixed(1)}%`
          : detail.status === 'run'
            ? '未开始'
            : PLACEHOLDER,
      ratio: ttft !== null && totalMs > 0 ? ttft / totalMs : null,
      target: ttft,
      format: 'ms',
      suffix: null,
    },
    {
      key: 'tokens',
      label: 'Tokens',
      value: tin === null || tout === null ? PLACEHOLDER : nf(tin + tout),
      sub: `${tin === null ? PLACEHOLDER : tin} in / ${tout === null ? PLACEHOLDER : tout} out`,
      ratio: tin !== null && tout !== null && tin + tout > 0 ? tout / (tin + tout) : null,
      target: tin === null || tout === null ? null : tin + tout,
      format: 'int',
      suffix: null,
    },
    {
      key: 'recall',
      label: '召回',
      value: recalled !== null ? `${recalled} → ${kept ?? PLACEHOLDER}` : PLACEHOLDER,
      sub:
        recalled !== null && kept !== null && recalled > 0
          ? `保留率 ${Math.round((kept / recalled) * 100)}%`
          : recalled === 0
            ? '空召回'
            : recalled !== null
              ? '已召回，中止前未保留'
              : '无命中',
      ratio: recalled !== null && kept !== null && recalled > 0 ? kept / recalled : null,
      target: recalled,
      format: 'pair',
      suffix: kept === null ? PLACEHOLDER : String(kept),
    },
    {
      key: 'cite',
      label: '引用',
      value: cites !== null && cites > 0 ? `${cites} 处` : PLACEHOLDER,
      sub: citedDocs !== null ? `覆盖 ${citedDocs} 篇文档` : PLACEHOLDER,
      ratio: recalled !== null && cites !== null && recalled > 0 ? cites / recalled : null,
      target: cites !== null && cites > 0 ? cites : null,
      format: 'cite',
      suffix: null,
    },
  ]

  /* 占比条：有耗时的阶段按比例分段。 */
  const share: ShareSegment[] = stagesRaw
    .map((raw) => {
      const stage = asRecord(raw) ?? {}
      const ms = stageMs(stage)
      return {
        ratio: totalMs > 0 ? ms / totalMs : 0,
        bad: stage.status === 'error',
        label: asString(stage.name) ?? '',
      }
    })
    .filter((s) => s.ratio > 0)

  /* 漏斗：候选 / 融合 / 保留 / 引用。 */
  const candidate = asNumber(trace.candidateCount)
  const funnel: FunnelCellModel[] = [
    { key: 'candidate', label: '候选', value: nf(candidate), unit: '条', ratio: candidate !== null ? 1 : null },
    {
      key: 'recalled',
      label: '融合',
      value: nf(recalled),
      unit: '条',
      ratio: candidate !== null && recalled !== null && candidate > 0 ? recalled / candidate : null,
    },
    {
      key: 'kept',
      label: '重排保留',
      value: nf(kept),
      unit: '条',
      ratio: recalled !== null && kept !== null && recalled > 0 ? kept / recalled : null,
    },
    {
      key: 'cites',
      label: '引用',
      value: nf(cites),
      unit: '处',
      ratio: recalled !== null && cites !== null && recalled > 0 ? cites / recalled : null,
    },
  ]

  /* 检索明细：只列后端真实采集的字段。BM25 / 向量各自耗时后端未拆分，这里不出现，避免用 0 冒充。 */
  const retrieval = asRecord(payload.retrieval)
  const retrievalAttempt = asRecord(asArray(retrieval?.attempts)[0])
  const drops = asRecord(trace.drops)
  const matchedCount = (channel: string): number =>
    hitsRaw.filter((raw) => asArray(asRecord(raw)?.matchedBy).includes(channel)).length
  // gate 只解析一次：明细行与答案结论共用同一个值。
  const gateStatus = asString(asRecord(trace.gate)?.status)
  // 检索明细行统一走这里：null 一律「—」，不把未采集渲染成 0。
  const row = (k: string, value: number | null, fmt: (n: number) => string = (n) => `${n} 条`): RetrievalRowModel => ({
    k,
    v: value === null ? PLACEHOLDER : fmt(value),
  })
  const retrievalRows = [
    { k: '检索耗时', v: msText(asNumber(retrievalAttempt?.ms)) },
    row('候选上限', asNumber(retrieval?.candidateLimit)),
    row('候选倍率', asNumber(retrieval?.candidateMultiplier), (n) => `×${n}`),
    row('返回 TopK', asNumber(retrieval?.topK)),
    row('BM25 权重', asNumber(retrieval?.bm25Weight), String),
    row('向量权重', asNumber(retrieval?.vectorWeight), String),
    row('RRF k', asNumber(retrieval?.rrfK), String),
    // direct 运行没有 attempt：通道命中数属未采集，不能渲染成「0 条」。
    row('BM25 命中', retrievalAttempt === null ? null : matchedCount('bm25')),
    row('向量命中', retrievalAttempt === null ? null : matchedCount('vector')),
    row('去重', asNumber(drops?.duplicate)),
    row('低分淘汰', asNumber(drops?.low_score)),
    row('预算淘汰', asNumber(drops?.budget)),
    { k: '证据门禁', v: gateStatus ?? PLACEHOLDER },
  ]

  /* 命中表：四列分数 BM25 / 向量 / RRF / CE。各列量纲不同（BM25 原始分可 >1、RRF 约 0.01），
     条宽按本列最大值归一，避免整列被压成细线或溢出。 */
  const scoreLabels = ['BM25', '向量', 'RRF', 'CE'] as const
  const scoreKeys = ['bm25', 'vec', 'rrf', 'ce'] as const
  const scoreMax = scoreKeys.map((key) =>
    hitsRaw.reduce<number>((max, raw) => {
      const value = asNumber(asRecord(raw)?.[key])
      return value !== null && value > max ? value : max
    }, 0)
  )
  const hits: HitRowModel[] = hitsRaw.map((raw, index) => {
    const rec = asRecord(raw) ?? {}
    const scores: HitScoreModel[] = scoreKeys.map((key, si) => {
      const value = asNumber(rec[key])
      return {
        label: scoreLabels[si],
        value,
        pct: value !== null && scoreMax[si] > 0 ? Math.round((value / scoreMax[si]) * 100) : null,
      }
    })
    return {
      n: asNumber(rec.n) ?? index + 1,
      chunkId: asString(rec.chunkId) ?? PLACEHOLDER,
      documentId: asString(rec.documentId) ?? PLACEHOLDER,
      revisionId: asString(rec.revisionId) ?? PLACEHOLDER,
      doc: asString(rec.doc) ?? PLACEHOLDER,
      page: asNumber(rec.page),
      section: asString(rec.section),
      text: asString(rec.text) ?? '',
      matchedBy: asArray(rec.matchedBy).filter((item): item is string => typeof item === 'string'),
      kept: rec.kept === true,
      drop: asString(rec.drop),
      score: asNumber(rec.ce) ?? asNumber(rec.rrf),
      scores,
    }
  })

  const answer = asString(trace.ans) ?? ''
  const status = detail.status
  const answerNote = answerNoteOf(status, answer, gateStatus)
  const hitsEmptyReason =
    status === 'err'
      ? '检索阶段失败，没有产生片段'
      : status === 'run'
        ? '检索进行中'
        : status === 'stopped'
          ? '中止前没有产出片段'
          : '没有命中片段'

  const keptEvidence = kept ?? hits.filter((h) => h.kept).length

  return {
    runId,
    status,
    startedLabel: formatStartedAt(asString(trace.started)),
    model: asString(trace.model) ?? PLACEHOLDER,
    stopLabel: trace.stopEnum !== undefined ? STOP_LABELS[String(trace.stopEnum)] ?? null : null,
    question: asString(trace.q) ?? '',
    rewritten: asString(trace.rewritten),
    metrics,
    share,
    stages,
    stageCount: stagesRaw.length,
    subCount,
    funnel,
    retrievalRows,
    hits,
    hitsEmpty: hits.length === 0,
    hitsEmptyReason,
    answer,
    answerEmpty: answer === '',
    answerNote,
    citedCount: cites,
    keptEvidence,
    inspSlots,
    payloadText: formatPayload(payload),
    hasData: status !== null || payload !== null,
    error: errorRecord
      ? {
          code: asString(errorRecord.code) ?? PLACEHOLDER,
          message: asString(errorRecord.message) ?? PLACEHOLDER,
          stage: asString(errorRecord.stage),
        }
      : null,
  }
}
