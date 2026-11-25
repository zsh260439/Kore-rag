import type { LlmProviderConfig } from './provider-config.js'
import { isPlainObject, normalizeChatContent } from './llm-json.js'

/**
 * OpenAI 兼容 chat/completions 客户端（迁移自原项目 control-plane-chat-completion.ts）。
 * 不依赖 SDK：原生 fetch + SSE 解析；支持真实逐片段 onDelta 回调与超时/中止语义。
 * provider 原始返回属外部不可信边界，正文与 usage 都在此处归一，不向调用方透传原始对象。
 */

export interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ProviderUsage {
  promptTokens: number | null
  completionTokens: number | null
  totalTokens: number | null
}

export interface ProviderCompletion {
  text: string
  model: string | null
  usage: ProviderUsage
  /** provider 真实返回的思考内容（reasoning_content/reasoning）；无则为空串，不用模板补造。 */
  reasoning: string
}

export interface CompletionInvokeOptions {
  config: LlmProviderConfig
  messages: ChatCompletionMessage[]
  signal: AbortSignal
  onDelta?: (delta: string) => void
  onReasoning?: (delta: string) => void
  fetchImpl?: typeof fetch
}

/** DS 系列默认开启思考，问答 JSON/正文调用需显式关闭（迁移自原实现常量）。 */
const DISABLED_THINKING = { thinking: { type: 'disabled' } } as const

const DEFAULT_BASE_URL = 'https://api.openai.com/v1'

export class LlmProviderTimeoutError extends Error {
  constructor() {
    super('llm_provider_timeout')
  }
}

export class LlmProviderHttpError extends Error {
  constructor(public readonly status: number) {
    super(`llm_provider_http_${status}`)
  }
}

/** 构造请求体；单独导出便于测试核对字段，不拼接密钥。 */
export function buildCompletionBody(options: {
  config: LlmProviderConfig
  messages: ChatCompletionMessage[]
}): Record<string, unknown> {
  return {
    model: options.config.model,
    messages: options.messages,
    temperature: 0,
    max_tokens: options.config.maxTokens,
    stream: true,
    stream_options: { include_usage: true },
    ...DISABLED_THINKING
  }
}

export async function invokeChatCompletion(options: CompletionInvokeOptions): Promise<ProviderCompletion> {
  const fetchImpl = options.fetchImpl ?? fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.config.timeoutMs)

  const onExternalAbort = () => controller.abort()
  if (options.signal.aborted) controller.abort()
  options.signal.addEventListener('abort', onExternalAbort, { once: true })

  try {
    const response = await fetchImpl(buildCompletionsUrl(options.config.baseUrl), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${options.config.apiKey}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify(buildCompletionBody(options)),
      signal: controller.signal
    })

    if (!response.ok) {
      throw new LlmProviderHttpError(response.status)
    }

    const contentType = response.headers.get('content-type') ?? ''
    return contentType.includes('application/json')
      ? parseNonStreamResponse(await response.json() as unknown)
      : consumeStreamResponse(response, options.onDelta, options.onReasoning)
  } catch (error) {
    if (isAbortError(error)) {
      if (options.signal.aborted) throw error
      throw new LlmProviderTimeoutError()
    }
    throw error
  } finally {
    clearTimeout(timer)
    options.signal.removeEventListener('abort', onExternalAbort)
  }
}

/** SSE 消费：逐 data 帧取 delta.content 回调；reasoning 与 usage 分别按帧聚合，usage 以末帧非空值为准。 */
async function consumeStreamResponse(
  response: Response,
  onDelta?: (delta: string) => void,
  onReasoning?: (delta: string) => void
): Promise<ProviderCompletion> {
  const reader = response.body?.getReader()
  if (!reader) {
    throw new Error('llm_provider_empty_body')
  }

  const decoder = new TextDecoder()
  let buffer = ''
  let text = ''
  let reasoning = ''
  let model: string | null = null
  let usage: ProviderUsage = { promptTokens: null, completionTokens: null, totalTokens: null }

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const payload = trimmed.slice(5).trim()
      if (payload === '[DONE]') continue

      const frame = safeJsonParse(payload)
      if (!isPlainObject(frame)) continue

      const frameModel = readModel(frame)
      if (frameModel) model = frameModel

      const deltaContent = readDeltaContent(frame)
      if (deltaContent) {
        text += deltaContent
        onDelta?.(deltaContent)
      }

      const deltaReasoning = readDeltaReasoning(frame)
      if (deltaReasoning) {
        reasoning += deltaReasoning
        onReasoning?.(deltaReasoning)
      }

      const frameUsage = readUsage(frame.usage)
      if (frameUsage) usage = frameUsage
    }
  }

  return { text: text.trim(), reasoning: reasoning.trim(), model, usage }
}

/** 非流式兜底：provider 忽略 stream 或返回 JSON 时，一次性解析正文、reasoning 与 usage。 */
function parseNonStreamResponse(value: unknown): ProviderCompletion {
  const emptyUsage: ProviderUsage = { promptTokens: null, completionTokens: null, totalTokens: null }
  if (!isPlainObject(value)) {
    return { text: '', reasoning: '', model: null, usage: emptyUsage }
  }

  const choice = Array.isArray(value.choices) ? (value.choices[0] as unknown) : null
  const message = isPlainObject(choice) ? choice.message : null
  const text = isPlainObject(message) ? normalizeChatContent(message.content) : ''
  const reasoning = isPlainObject(message) ? normalizeChatReasoning(message) : ''
  const model = typeof value.model === 'string' ? value.model : null

  return { text, reasoning, model, usage: readUsage(value.usage) ?? emptyUsage }
}

function buildCompletionsUrl(baseUrl: string | null): string {
  const normalized = (baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, '')
  return `${normalized}/chat/completions`
}

function readModel(frame: Record<string, unknown>): string | null {
  return typeof frame.model === 'string' ? frame.model : null
}

function readDeltaContent(frame: Record<string, unknown>): string {
  const choice = Array.isArray(frame.choices) ? (frame.choices[0] as unknown) : null
  const delta = isPlainObject(choice) ? choice.delta : null
  return isPlainObject(delta) && typeof delta.content === 'string' ? delta.content : ''
}

/** 兼容 DeepSeek `reasoning_content` 与通用 `reasoning` 两种字段名；都缺失返回空串。 */
function readDeltaReasoning(frame: Record<string, unknown>): string {
  const choice = Array.isArray(frame.choices) ? (frame.choices[0] as unknown) : null
  const delta = isPlainObject(choice) ? choice.delta : null
  if (!isPlainObject(delta)) return ''
  if (typeof delta.reasoning_content === 'string') return delta.reasoning_content
  if (typeof delta.reasoning === 'string') return delta.reasoning
  return ''
}

function normalizeChatReasoning(message: Record<string, unknown>): string {
  const raw = typeof message.reasoning_content === 'string'
    ? message.reasoning_content
    : typeof message.reasoning === 'string'
      ? message.reasoning
      : null
  return (raw ?? '').trim()
}

function readUsage(value: unknown): ProviderUsage | null {
  if (!isPlainObject(value)) return null
  return {
    promptTokens: readTokenCount(value.prompt_tokens),
    completionTokens: readTokenCount(value.completion_tokens),
    totalTokens: readTokenCount(value.total_tokens)
  }
}

function readTokenCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function safeJsonParse(payload: string): unknown {
  try {
    return JSON.parse(payload)
  } catch {
    return null
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}
