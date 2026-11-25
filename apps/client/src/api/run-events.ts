import type { PublicError } from '@kore/share-type'
import type { MessageCitation, ThreadMessage } from '../types/thread'
import type { RunEventEnvelope } from './chat-transport'
import {
  payloadRowsOf,
  routeLabelOf,
  serviceLabelOf,
  stageMetaOf,
  type ProcessStep,
  type ProcessStepPayloadRow,
  type ProcessStepState
} from '../process/process-steps'

function normalizeError(value: unknown): PublicError | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  return {
    code: typeof record.code === 'string' ? record.code : 'PROVIDER_ERROR',
    message: typeof record.message === 'string' ? record.message : '执行失败',
    stage: typeof record.stage === 'string' ? record.stage : null,
    details: record.details && typeof record.details === 'object' ? (record.details as Record<string, unknown>) : null,
    requestId: typeof record.requestId === 'string' ? record.requestId : null,
    spanId: typeof record.spanId === 'string' ? record.spanId : null
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function normalizeCitation(raw: unknown): MessageCitation | null {
  const record = asRecord(raw)
  if (!record) return null
  const n = Number(record.n)
  if (!Number.isInteger(n) || n <= 0) return null
  const page = typeof record.page === 'number' && Number.isFinite(record.page) ? record.page : null
  const score = typeof record.score === 'number' && Number.isFinite(record.score) ? record.score : null
  return {
    n,
    documentName: textOrNull(record.documentName),
    chunkId: textOrNull(record.chunkId),
    documentId: textOrNull(record.documentId),
    revisionId: textOrNull(record.revisionId),
    indexVersionId: textOrNull(record.indexVersionId),
    page,
    section: textOrNull(record.section),
    text: textOrNull(record.text),
    score
  }
}

function normalizeCitations(raw: unknown): MessageCitation[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map(normalizeCitation)
    .filter((citation): citation is MessageCitation => citation !== null)
}

function normalizeCitationErrors(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
}

/**
 * 从事件数据或终态 payload 落引用；已有真实引用不被空结果覆盖。
 * 契约外字段不读取，缺字段落 null，不补造文档名或分数。
 */
function applyCitationPayload(message: ThreadMessage, source: unknown): void {
  const record = asRecord(source)
  if (!record) return
  const payload = asRecord(record.payload) ?? record

  const citations = normalizeCitations(payload.citations)
  if (citations.length > 0) message.citations = citations

  if (Array.isArray(payload.citationErrors)) {
    message.citationErrors = normalizeCitationErrors(payload.citationErrors)
  }
}

function upsertStep(message: ThreadMessage, id: string, init: Omit<ProcessStep, 'id' | 'open'>): ProcessStep {
  if (!message.steps) message.steps = []
  const existing = message.steps.find((step) => step.id === id)
  if (existing) return existing
  const step: ProcessStep = { id, ...init, open: false }
  message.steps.push(step)
  return step
}

function findStep(message: ThreadMessage, id: string): ProcessStep | undefined {
  return message.steps?.find((step) => step.id === id)
}

function latestToolStep(message: ThreadMessage): ProcessStep | undefined {
  const steps = message.steps ?? []
  return steps.at(-1)?.type === 'tool' ? steps.at(-1) : undefined
}

function pushRow(step: ProcessStep, row: ProcessStepPayloadRow): void {
  if (step.payload.some((item) => item.label === row.label)) return
  step.payload = [...step.payload, row]
}

function appendMetric(step: ProcessStep, label: string, raw: unknown): void {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return
  pushRow(step, { label, value: String(raw) })
}

function closeSteps(message: ThreadMessage, state: ProcessStepState): void {
  for (const step of message.steps ?? []) {
    if (step.state === 'run') step.state = state
  }
}

/** 终态事件之外的过程事件只更新既有消息；引用只采纳 citations.ready 与终态 payload 的真实映射。 */
export function applyRunEvent(message: ThreadMessage, event: RunEventEnvelope): void {
  // 无 ms 字段的步骤（路由决策、过程叙述）按真实事件时间戳差计时，不估算、不补造。
  const prevAt = message.lastEventAt
  const occurredAt = Date.parse(event.occurredAt)
  const elapsed = Number.isFinite(occurredAt) && typeof prevAt === 'number' ? Math.max(0, occurredAt - prevAt) : null
  if (Number.isFinite(occurredAt)) message.lastEventAt = occurredAt

  switch (event.type) {
    case 'answer.delta': {
      const text = typeof event.data.text === 'string' ? event.data.text : ''
      message.text += text
      if (message.process) message.process.hasAnswerDelta = true
      return
    }
    case 'stage.started': {
      const name = typeof event.data.name === 'string' ? event.data.name : ''
      const service = typeof event.data.service === 'string' ? event.data.service : ''
      const span = typeof event.data.span === 'string' && event.data.span ? event.data.span : name
      const meta = stageMetaOf(name, service)
      upsertStep(message, span, {
        type: meta.type,
        title: meta.title,
        sub: serviceLabelOf(service),
        text: null,
        ms: null,
        state: 'run',
        icon: meta.icon,
        payload: []
      })
      return
    }
    case 'stage.completed': {
      const span = typeof event.data.span === 'string' ? event.data.span : ''
      const step = findStep(message, span)
      if (!step) return
      const status = typeof event.data.status === 'string' ? event.data.status : ''
      step.state = status === 'error' ? 'failed' : 'done'
      step.ms = typeof event.data.ms === 'number' ? event.data.ms : null
      const output = asRecord(event.data.output)
      if (output) for (const row of payloadRowsOf(output)) pushRow(step, row)
      return
    }
    case 'route.decided': {
      const route = typeof event.data.route === 'string' ? event.data.route : ''
      const channels = Array.isArray(event.data.channels) ? event.data.channels.map((c) => routeLabelOf(String(c)) ?? String(c)).join('、') : ''
      const step = upsertStep(message, 'route-decision', {
        type: 'think',
        title: '路由决策',
        sub: routeLabelOf(route),
        text: null,
        ms: elapsed,
        state: 'done',
        icon: 'i-spark',
        payload: channels ? [{ label: '通道', value: channels }] : []
      })
      if (step.ms === null) step.ms = elapsed
      return
    }
    case 'retrieval.completed': {
      const step =
        latestToolStep(message) ??
        upsertStep(message, `retrieval-${event.seq}`, {
          type: 'tool',
          title: '混合检索',
          sub: null,
          text: null,
          ms: null,
          state: 'run',
          icon: 'i-db',
          payload: []
        })
      appendMetric(step, '候选', event.data.candidateCount)
      appendMetric(step, '召回', event.data.recalled)
      appendMetric(step, '保留', event.data.kept)
      return
    }
    case 'evidence.completed': {
      const step = latestToolStep(message)
      if (!step) return
      const status = typeof event.data.status === 'string' ? event.data.status : ''
      if (status) pushRow(step, { label: '门禁', value: status })
      return
    }
    case 'process.narrative': {
      if (!message.process) return
      message.process.narrative = typeof event.data.text === 'string' ? event.data.text : ''
      const text = textOrNull(event.data.text)
      if (text) {
        const spanId = textOrNull(event.data.spanId)
        const id = spanId ? `narrative-${spanId}` : `narrative-${event.seq}`
        const step = upsertStep(message, id, {
          type: 'think',
          // 模板过程叙述不是模型思考：只有真实 reasoning.delta 才叫「深度思考」（D-23）。
          title: '检索小结',
          sub: '过程叙述',
          text,
          ms: elapsed,
          state: 'done',
          icon: 'i-spark',
          payload: []
        })
        step.text = text
        if (step.ms === null) step.ms = elapsed
      }
      return
    }
    case 'reasoning.delta': {
      const text = typeof event.data.text === 'string' ? event.data.text : ''
      if (!text) return
      const step = upsertStep(message, 'reasoning', {
        type: 'think',
        title: '深度思考',
        sub: '模型推理',
        text: '',
        ms: 0,
        state: 'run',
        icon: 'i-spark',
        payload: []
      })
      step.text = (step.text ?? '') + text
      if (elapsed !== null) step.ms = (step.ms ?? 0) + elapsed
      return
    }
    case 'citations.ready': {
      applyCitationPayload(message, event.data)
      return
    }
    case 'run.completed':
      message.status = 'ok'
      closeSteps(message, 'done')
      applyCitationPayload(message, event.data)
      return
    case 'run.cancelled':
      message.status = 'stopped'
      closeSteps(message, 'done')
      return
    case 'run.failed':
      message.status = 'err'
      closeSteps(message, 'failed')
      message.error = normalizeError(event.data.error) ?? {
        code: 'PROVIDER_ERROR',
        message: '执行失败',
        stage: null,
        details: null,
        requestId: null,
        spanId: null
      }
      return
    default:
      return
  }
}
