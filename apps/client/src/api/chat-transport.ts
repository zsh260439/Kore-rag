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

export interface ChatTransport {
  createMessage(conversationId: string, body: SendMessageBody): Promise<TransportResponse>
  openStream(runId: string): Promise<TransportResponse<{ events: RunEventEnvelope[] }>>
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

/** HTTP 边界：只负责请求/响应序列化，事件语义归 use-thread 与事件归约处理。 */
export function createHttpTransport(baseUrl: string = DEFAULT_API_BASE_URL): ChatTransport {
  async function request<T>(path: string, init?: RequestInit): Promise<TransportResponse<T>> {
    const response = await fetch(`${baseUrl}${path}`, {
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
    openStream(runId) {
      return request<{ events: RunEventEnvelope[] }>('/api/chat/stream', {
        method: 'POST',
        body: JSON.stringify({ runId })
      })
    },
    cancel(runId, reason) {
      return request(`/api/runs/${encodeURIComponent(runId)}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason ?? '用户停止' })
      })
    }
  }
}
