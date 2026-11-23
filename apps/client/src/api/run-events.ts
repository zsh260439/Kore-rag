import type { PublicError } from '@kore/share-type'
import type { MessageCitation, ThreadMessage } from '../types/thread'
import type { RunEventEnvelope } from './chat-transport'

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

/** 终态事件之外的过程事件只更新既有消息；引用只采纳 citations.ready 与终态 payload 的真实映射。 */
export function applyRunEvent(message: ThreadMessage, event: RunEventEnvelope): void {
  switch (event.type) {
    case 'answer.delta': {
      const text = typeof event.data.text === 'string' ? event.data.text : ''
      message.text += text
      if (message.process) message.process.hasAnswerDelta = true
      return
    }
    case 'process.narrative': {
      if (!message.process) return
      message.process.narrative = typeof event.data.text === 'string' ? event.data.text : ''
      return
    }
    case 'citations.ready': {
      applyCitationPayload(message, event.data)
      return
    }
    case 'run.completed':
      message.status = 'ok'
      applyCitationPayload(message, event.data)
      return
    case 'run.cancelled':
      message.status = 'stopped'
      return
    case 'run.failed':
      message.status = 'err'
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
