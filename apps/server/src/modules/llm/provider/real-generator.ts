import type { TokenUsage } from '@kore/share-type'
import type { AnswerGenerator, GenerateInput, GenerateResult } from '../../runs/rag-run-executor.js'
import type { LlmProviderConfig } from './provider-config.js'
import {
  invokeChatCompletion,
  type CompletionInvokeOptions,
  type ProviderCompletion,
  type ProviderUsage
} from './chat-completion.js'
import { buildQaMessages } from './qa-prompts.js'

/**
 * 真实 LLM 生成器：实现现有 AnswerGenerator 端口，执行器零改动。
 * - 真实 model 名、真实 provider usage（缺失置 null，不估算补齐）；
 * - provider 支持流式时 onDelta 走真实逐片段回调；不支持时由客户端一次性回填；
 * - 超时/中止语义透传；provider 失败抛错由执行器落 err，不静默成功、不编造答案或 usage；
 * - 未配置 provider 时不进入本生成器（由 service 选择器降级到抽取式）。
 */

export class LlmProviderNotConfiguredError extends Error {
  constructor() {
    super('llm_provider_not_configured')
  }
}

export class LlmEmptyQuestionError extends Error {
  constructor() {
    super('llm_empty_question')
  }
}

export class LlmEmptyAnswerError extends Error {
  constructor() {
    super('llm_empty_answer')
  }
}

export interface RealLlmGeneratorDeps {
  config: LlmProviderConfig
  /** 可注入调用端，便于 mock 单测；缺省走原生 fetch 客户端。 */
  invoke?: (options: CompletionInvokeOptions) => Promise<ProviderCompletion>
}

export class RealLlmGenerator implements AnswerGenerator {
  private readonly invoke: (options: CompletionInvokeOptions) => Promise<ProviderCompletion>

  constructor(private readonly deps: RealLlmGeneratorDeps) {
    this.invoke = deps.invoke ?? invokeChatCompletion
  }

  async generate(input: GenerateInput): Promise<GenerateResult> {
    if (!this.deps.config.configured) {
      throw new LlmProviderNotConfiguredError()
    }
    if (!input.question.trim()) {
      throw new LlmEmptyQuestionError()
    }

    const startedAt = Date.now()
    let text = ''
    let reasoning = ''
    let chunks = 0
    let ttftMs: number | null = null
    let model = this.deps.config.model

    const emit = (delta: string): void => {
      if (!delta) return
      if (ttftMs === null) ttftMs = Date.now() - startedAt
      input.onDelta(delta)
      text += delta
      chunks += 1
    }

    let completion: ProviderCompletion
    try {
      completion = await this.invoke({
        config: this.deps.config,
        messages: buildQaMessages(input),
        signal: input.signal,
        onDelta: emit,
        onReasoning: (delta) => {
          reasoning += delta
        }
      })
    } catch (error) {
      if (input.signal.aborted) {
        return this.buildAbortedResult(text, reasoning, chunks, ttftMs, startedAt)
      }
      throw error
    }

    // 非流式兜底：客户端未逐片段回调时，一次性回填到同一回调通道。
    if (!text && completion.text) {
      emit(completion.text)
    }
    if (!reasoning && completion.reasoning) {
      reasoning = completion.reasoning
    }
    if (completion.model) model = completion.model

    if (input.signal.aborted) {
      return this.buildAbortedResult(text, reasoning, chunks, ttftMs, startedAt)
    }
    if (!text.trim()) {
      throw new LlmEmptyAnswerError()
    }

    const trimmedReasoning = reasoning.trim()
    return {
      text,
      model,
      usage: toTokenUsage(completion.usage),
      ttftMs,
      chunks,
      genMs: Date.now() - startedAt,
      aborted: false,
      reasoning: trimmedReasoning || undefined
    }
  }

  private buildAbortedResult(
    text: string,
    reasoning: string,
    chunks: number,
    ttftMs: number | null,
    startedAt: number
  ): GenerateResult {
    const trimmedReasoning = reasoning.trim()
    return {
      text,
      model: this.deps.config.model,
      usage: { input: null, output: null, total: null, source: 'unknown' },
      ttftMs,
      chunks,
      genMs: Date.now() - startedAt,
      aborted: true,
      reasoning: trimmedReasoning || undefined
    }
  }
}

function toTokenUsage(usage: ProviderUsage): TokenUsage {
  const present = usage.promptTokens !== null || usage.completionTokens !== null || usage.totalTokens !== null
  return {
    input: usage.promptTokens,
    output: usage.completionTokens,
    total: usage.totalTokens,
    source: present ? 'provider' : 'unknown'
  }
}
