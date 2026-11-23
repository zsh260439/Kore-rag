import type { ProcessKind, PublicError } from '@kore/share-type'
import type { ThreadMessage } from '../types/thread'
import type { RunEventEnvelope } from './chat-transport'

const PROCESS_KINDS: readonly ProcessKind[] = ['dots', 'template', 'reasoning']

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

/** 终态事件之外的过程事件只更新既有消息；不补造引用、检索指标或思考文本。 */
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
      const kind = event.data.kind
      if (typeof kind === 'string' && PROCESS_KINDS.includes(kind as ProcessKind)) {
        message.process.kind = kind as ProcessKind
      }
      message.process.narrative = typeof event.data.text === 'string' ? event.data.text : ''
      return
    }
    case 'run.completed':
      message.status = 'ok'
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
