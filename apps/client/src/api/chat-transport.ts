import type { SendMessageBody } from '@kore/share-type'

export const DEFAULT_API_BASE_URL = 'http://localhost:3101'

export interface TransportResponse<T = unknown> {
  status: number
  body: T
}

export interface RunEventEnvelope {
  v: 1
  runId: string
  seq: number
  type: string
  occurredAt: string
  data: Record<string, unknown>
}

export type RunEventListener = (event: RunEventEnvelope) => void

/**
 * 流订阅句柄：
 * - onEvent 逐条回调 live / 回放事件；
 * - done 在终态事件到达或连接关闭后 resolve；
 * - close 主动断开（stop / 卸载），幂等；events 为已收到事件副本。
 */
export interface StreamHandle {
  status: number
  body: unknown
  events: RunEventEnvelope[]
  close: () => void
  done: Promise<void>
}

export interface ChatTransport {
  createMessage(conversationId: string, body: SendMessageBody): Promise<TransportResponse>
  openStream(runId: string, onEvent: RunEventListener): Promise<StreamHandle>
  cancel(runId: string, reason?: string): Promise<TransportResponse>
}

/** NDJSON 逐行解析；空行与纯空白行忽略。 */
export function parseNdjson(text: string): RunEventEnvelope[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as RunEventEnvelope)
}

/** NDJSON 增量解析器：跨 chunk 保留未收尾行，flush 输出最后一行。 */
export function createNdjsonParser(onEvent: RunEventListener): {
  push: (chunk: string) => void
  flush: () => void
} {
  let buffer = ''

  function drain(): void {
    let index: number
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trim()
      buffer = buffer.slice(index + 1)
      if (line) onEvent(JSON.parse(line) as RunEventEnvelope)
    }
  }

  return {
    push(chunk: string) {
      buffer += chunk
      drain()
    },
    flush() {
      const line = buffer.trim()
      buffer = ''
      if (line) onEvent(JSON.parse(line) as RunEventEnvelope)
    }
  }
}

/** 显式入参优先；其次 VITE_API_BASE_URL（独立端口验收用）；缺省 3101。 */
export function resolveBaseUrl(explicit?: string): string {
  if (explicit) return explicit
  const envBase = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL
  return envBase || DEFAULT_API_BASE_URL
}

/** HTTP 边界：只负责请求/响应序列化，事件语义归 use-thread 与事件归约处理。 */
export function createHttpTransport(baseUrl?: string): ChatTransport {
  const baseUrlResolved = resolveBaseUrl(baseUrl)
  async function request<T>(path: string, init?: RequestInit): Promise<TransportResponse<T>> {
    const response = await fetch(`${baseUrlResolved}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init
    })
    const contentType = response.headers.get('content-type') ?? ''
    const raw = await response.text()
    const body = contentType.includes('x-ndjson')
      ? ({ events: parseNdjson(raw) } as T)
      : raw
        ? (JSON.parse(raw) as T)
        : (null as T)
    return { status: response.status, body }
  }

  return {
    createMessage(conversationId, body) {
      return request(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
        method: 'POST',
        body: JSON.stringify(body)
      })
    },

    async openStream(runId, onEvent): Promise<StreamHandle> {
      const response = await fetch(`${baseUrlResolved}/api/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId })
      })
      const events: RunEventEnvelope[] = []
      const emit: RunEventListener = (event) => {
        events.push(event)
        onEvent(event)
      }

      if (response.status !== 200) {
        const raw = await response.text()
        const body = raw ? JSON.parse(raw) : null
        return { status: response.status, body, events, close: () => undefined, done: Promise.resolve() }
      }

      let reader: ReadableStreamDefaultReader<Uint8Array> | null = null
      let closeRequested = false
      const close = () => {
        if (closeRequested) return
        closeRequested = true
        if (reader) void reader.cancel().catch(() => undefined)
      }

      const done = (async () => {
        const stream = response.body
        if (stream === null) {
          const raw = await response.text()
          for (const event of parseNdjson(raw)) emit(event)
          return
        }
        reader = stream.getReader()
        const decoder = new TextDecoder()
        const parser = createNdjsonParser(emit)
        for (;;) {
          const { value, done: readerDone } = await reader.read()
          if (readerDone) break
          parser.push(decoder.decode(value, { stream: true }))
        }
        parser.flush()
      })().catch(() => undefined)

      return { status: 200, body: null, events, close, done }
    },

    cancel(runId, reason) {
      return request(`/api/runs/${encodeURIComponent(runId)}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason ?? '用户停止' })
      })
    }
  }
}
