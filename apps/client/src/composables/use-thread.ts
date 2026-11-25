import { computed, reactive, ref, type Ref } from 'vue'
import type { ExecutionMode, PublicError } from '@kore/share-type'
import type { ThreadMessage } from '../types/thread'
import { applyRunEvent } from '../api/run-events'
import { createHttpTransport, type ChatTransport, type StreamHandle, type TransportResponse } from '../api/chat-transport'

export interface ThreadOptions {
  now: () => string
  nextId: () => string
  transport?: ChatTransport
  mode?: Ref<ExecutionMode>
  think?: Ref<boolean>
}

const FALLBACK_ERROR: PublicError = {
  code: 'PROVIDER_ERROR',
  message: '无法连接后端服务',
  stage: null,
  details: null,
  requestId: null,
  spanId: null
}

function errorFromResponse(status: number, body: unknown): PublicError {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>
    if (typeof record.code === 'string') {
      return {
        code: record.code,
        message: typeof record.message === 'string' ? record.message : '请求被拒绝',
        stage: null,
        details: null,
        requestId: null,
        spanId: null
      }
    }
  }
  return { ...FALLBACK_ERROR, message: `后端返回 ${status}` }
}

function readRunId(body: Record<string, unknown>): string | null {
  if (typeof body.runId === 'string') return body.runId
  const snapshot = body.snapshot
  if (snapshot && typeof snapshot === 'object') {
    const candidate = (snapshot as Record<string, unknown>).runId
    if (typeof candidate === 'string') return candidate
  }
  return null
}

/**
 * 会话态：send 创建真实 run 并订阅事件流回放，stop 调用真实 cancel。
 * 引用映射由事件归约层落到消息模型；检索明细等其余过程事件暂不投影展示。
 */
export function useThread(
  options: ThreadOptions,
  messages: Ref<ThreadMessage[]> = ref<ThreadMessage[]>([]),
  draft: Ref<string> = ref('')
) {
  const transport = options.transport ?? createHttpTransport()
  const activeStreams = new WeakMap<ThreadMessage, StreamHandle>()

  const running = computed(() => messages.value.some((message) => message.status === 'run'))
  const canSend = computed(() => draft.value.trim() !== '' && !running.value)

  function failMessage(active: ThreadMessage, error: PublicError): void {
    active.status = 'err'
    active.error = error
  }

  async function submit(conversationId: string, assistant: ThreadMessage, query: string): Promise<void> {
    const mode = options.mode?.value ?? 'rag'
    const think = options.think?.value ?? true
    try {
      const created: TransportResponse = await transport.createMessage(conversationId, {
        clientMessageId: assistant.id,
        query,
        mode,
        think,
        web: false,
        rewrite: false,
        kbIds: [],
        documentIds: [],
        attachments: [],
        clientConfigVersion: 0
      })

      if (created.status === 400 || created.status === 500) {
        failMessage(assistant, errorFromResponse(created.status, created.body))
        return
      }

      const body = (created.body ?? {}) as Record<string, unknown>
      const runId = readRunId(body)
      if (!runId) {
        failMessage(assistant, { ...FALLBACK_ERROR, message: '受理响应缺少 runId' })
        return
      }
      assistant.runId = runId

      const stream = await transport.openStream(runId, (event) => applyRunEvent(assistant, event))
      activeStreams.set(assistant, stream)
      if (stream.status !== 200) {
        activeStreams.delete(assistant)
        failMessage(assistant, errorFromResponse(stream.status, stream.body))
        return
      }

      try {
        await stream.done
      } catch {
        if (assistant.status === 'run') failMessage(assistant, FALLBACK_ERROR)
      } finally {
        activeStreams.delete(assistant)
      }
    } catch {
      if (assistant.status === 'run') failMessage(assistant, FALLBACK_ERROR)
    }
  }

  function send(conversationId: string, text: string): Promise<void> {
    const query = text.trim()
    if (!query || running.value) return Promise.resolve()

    const id = options.nextId()
    const at = options.now()
    messages.value.push({ id: `${id}-u`, role: 'user', at, text: query, status: 'ok' })
    // 用 reactive 包裹：后续 submit 通过本代理写 text/status 才能触发视图更新，
    // 直接 push 原始对象再改原始引用，Vue 追踪不到，答案不会渲染。
    const assistant: ThreadMessage = reactive({
      id: `${id}-a`,
      role: 'assistant',
      at,
      text: '',
      status: 'run',
      runId: null,
      process: { kind: 'dots', narrative: '', hasAnswerDelta: false }
    })
    messages.value.push(assistant)
    draft.value = ''
    return submit(conversationId, assistant, query)
  }

  async function stop(): Promise<void> {
    const active = messages.value.find((message) => message.status === 'run')
    if (!active) return
    activeStreams.get(active)?.close()
    if (active.runId) {
      try {
        await transport.cancel(active.runId, '用户停止')
      } catch {
        /* 取消结果以事件流终态为准，本地不重复报错 */
      }
    }
    active.status = 'stopped'
  }

  return { messages, draft, running, canSend, send, stop }
}
