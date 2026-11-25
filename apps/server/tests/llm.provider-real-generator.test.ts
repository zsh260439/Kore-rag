import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { AnswerGenerator, GenerateInput } from '../src/modules/runs/rag-run-executor.js'
import type { Candidate, EvidenceItem } from '../src/modules/retrieval/retrieval.types.js'
import { parseLlmProviderConfig, resolveLlmProviderConfig } from '../src/modules/llm/provider/provider-config.js'
import {
  invokeChatCompletion,
  LlmProviderHttpError,
  type CompletionInvokeOptions,
  type ProviderCompletion
} from '../src/modules/llm/provider/chat-completion.js'
import {
  RealLlmGenerator,
  LlmProviderNotConfiguredError,
  LlmEmptyQuestionError,
  LlmEmptyAnswerError
} from '../src/modules/llm/provider/real-generator.js'
import { LlmService } from '../src/modules/llm/llm.service.js'

function makeConfig(overrides: Record<string, string> = {}) {
  return parseLlmProviderConfig({
    LLM_API_KEY: 'test-key',
    LLM_MODEL: 'test-model',
    LLM_BASE_URL: 'https://example.com/v1',
    ...overrides
  })
}

function makeCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    chunkId: 'chunk-1',
    documentId: 'doc-1',
    revisionId: 'rev-1',
    indexVersionId: 'idx-7',
    knowledgeBaseId: 'kb-1',
    documentName: '上传规范.md',
    ext: 'md',
    page: 1,
    section: '容量限制',
    content: '产品文档上传单文件上限为 50MB；超过上限需拆分后上传。',
    documentRole: null,
    tags: [],
    bm25Score: 0.5,
    vectorScore: 0.5,
    rrfScore: 0.01,
    matchedBy: ['bm25'],
    ceScore: null,
    evidenceScore: 0,
    kept: true,
    drop: null,
    ...overrides
  }
}

function makeEvidence(index: number, candidate: Candidate): EvidenceItem {
  return { evidenceId: `ev-${index}`, citationIndex: index, candidate }
}

function makeInput(evidence: EvidenceItem[], signal: AbortSignal, question = '上传上限是多少'): GenerateInput {
  const deltas: string[] = []
  return {
    question,
    evidence,
    grounded: true,
    signal,
    onDelta: (text) => deltas.push(text)
  }
}

function sseResponse(frames: Array<Record<string, unknown>>): Response {
  const body = frames.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join('')
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' }
  })
}

describe('provider 客户端（mock fetch）', () => {
  it('SSE 流式：逐片段回调，usage 按 prompt/completion/total 真实映射，model 取响应值', async () => {
    const frames = [
      { model: 'deepseek-flash', choices: [{ delta: { content: '按规范，' } }], usage: null },
      { model: 'deepseek-flash', choices: [{ delta: { content: '单文件上限 50MB[1]。' } }], usage: null },
      {
        model: 'deepseek-flash',
        choices: [],
        usage: { prompt_tokens: 18, completion_tokens: 11, total_tokens: 29 }
      }
    ]
    const deltas: string[] = []
    const completion = await invokeChatCompletion({
      config: makeConfig(),
      messages: [{ role: 'user', content: '问题' }],
      signal: new AbortController().signal,
      onDelta: (delta) => deltas.push(delta),
      fetchImpl: async () => sseResponse(frames)
    })

    expect(completion.text).toBe('按规范，单文件上限 50MB[1]。')
    expect(completion.model).toBe('deepseek-flash')
    expect(completion.usage).toEqual({ promptTokens: 18, completionTokens: 11, totalTokens: 29 })
    expect(deltas).toEqual(['按规范，', '单文件上限 50MB[1]。'])
  })

  it('SSE reasoning_content：真实思考片段逐段回调并聚合，不混入正文', async () => {
    const frames = [
      {
        model: 'deepseek-flash',
        choices: [{ delta: { reasoning_content: '先定位上传限制相关摘录。', content: '按规范，' } }],
        usage: null
      },
      {
        model: 'deepseek-flash',
        choices: [{ delta: { reasoning_content: '摘录写明 50MB。', content: '单文件上限 50MB[1]。' } }],
        usage: { prompt_tokens: 18, completion_tokens: 11, total_tokens: 29 }
      }
    ]
    const reasoningDeltas: string[] = []
    const completion = await invokeChatCompletion({
      config: makeConfig(),
      messages: [{ role: 'user', content: '问题' }],
      signal: new AbortController().signal,
      onReasoning: (delta) => reasoningDeltas.push(delta),
      fetchImpl: async () => sseResponse(frames)
    })

    expect(completion.reasoning).toBe('先定位上传限制相关摘录。摘录写明 50MB。')
    expect(reasoningDeltas).toEqual(['先定位上传限制相关摘录。', '摘录写明 50MB。'])
    expect(completion.text).toBe('按规范，单文件上限 50MB[1]。')
  })

  it('非流式 JSON：一次性解析正文与 usage', async () => {
    const completion = await invokeChatCompletion({
      config: makeConfig(),
      messages: [{ role: 'user', content: '问题' }],
      signal: new AbortController().signal,
      fetchImpl: async () =>
        jsonResponse({
          model: 'deepseek-flash',
          choices: [{ message: { content: '单文件上限 50MB[1]。' } }],
          usage: { prompt_tokens: 10, completion_tokens: 6, total_tokens: 16 }
        })
    })

    expect(completion.text).toBe('单文件上限 50MB[1]。')
    expect(completion.usage).toEqual({ promptTokens: 10, completionTokens: 6, totalTokens: 16 })
  })

  it('provider HTTP 失败抛 LlmProviderHttpError，不返回编造正文', async () => {
    await expect(
      invokeChatCompletion({
        config: makeConfig(),
        messages: [{ role: 'user', content: '问题' }],
        signal: new AbortController().signal,
        fetchImpl: async () => jsonResponse({ error: 'unauthorized' }, 401)
      })
    ).rejects.toBeInstanceOf(LlmProviderHttpError)
  })

  it('外部中止透传 AbortError', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      invokeChatCompletion({
        config: makeConfig(),
        messages: [{ role: 'user', content: '问题' }],
        signal: controller.signal,
        fetchImpl: async (_url, init) => {
          if (init?.signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError')
          return sseResponse([])
        }
      })
    ).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('RealLlmGenerator 端口契约（mock invoke）', () => {
  const evidence = [makeEvidence(1, makeCandidate())]

  function stubInvoke(completion: ProviderCompletion) {
    return async (_options: CompletionInvokeOptions): Promise<ProviderCompletion> => completion
  }

  it('成功路径：真实 model/usage 透传，delta 计数与首片段 ttft 真实测量', async () => {
    const generator = new RealLlmGenerator({
      config: makeConfig(),
      invoke: stubInvoke({
        text: '单文件上限 50MB[1]。',
        model: 'deepseek-flash',
        reasoning: '',
        usage: { promptTokens: 18, completionTokens: 11, totalTokens: 29 }
      })
    })
    const deltas: string[] = []
    const result = await generator.generate({
      question: '上传上限是多少',
      evidence,
      grounded: true,
      signal: new AbortController().signal,
      onDelta: (text) => deltas.push(text)
    })

    expect(result.model).toBe('deepseek-flash')
    expect(result.usage).toEqual({ input: 18, output: 11, total: 29, source: 'provider' })
    expect(result.text).toBe('单文件上限 50MB[1]。')
    expect(result.aborted).toBe(false)
    expect(result.chunks).toBe(deltas.length)
    expect(result.ttftMs).not.toBeNull()
    expect(result.genMs).not.toBeNull()
    expect(result.reasoning).toBeUndefined()
  })

  it('非流式调用未逐片段回调时，一次性回填到 onDelta 通道', async () => {
    const generator = new RealLlmGenerator({
      config: makeConfig(),
      invoke: stubInvoke({
        text: '单文件上限 50MB[1]。',
        model: 'deepseek-flash',
        reasoning: '',
        usage: { promptTokens: 9, completionTokens: 5, totalTokens: 14 }
      })
    })
    const deltas: string[] = []
    const result = await generator.generate({
      question: '上传上限是多少',
      evidence,
      grounded: true,
      signal: new AbortController().signal,
      onDelta: (text) => deltas.push(text)
    })

    expect(deltas).toEqual(['单文件上限 50MB[1]。'])
    expect(result.chunks).toBe(1)
  })

  it('真实 reasoning 随结果透出；provider 无 reasoning 时结果不带该字段，不补造思考文本', async () => {
    const generator = new RealLlmGenerator({
      config: makeConfig(),
      invoke: stubInvoke({
        text: '单文件上限 50MB[1]。',
        model: 'deepseek-flash',
        reasoning: '先核对摘录中的容量阈值。',
        usage: { promptTokens: 9, completionTokens: 5, totalTokens: 14 }
      })
    })

    const withReasoning = await generator.generate({
      question: '上传上限是多少',
      evidence,
      grounded: true,
      signal: new AbortController().signal,
      onDelta: () => undefined
    })
    expect(withReasoning.reasoning).toBe('先核对摘录中的容量阈值。')

    const withoutReasoning = new RealLlmGenerator({
      config: makeConfig(),
      invoke: stubInvoke({
        text: '单文件上限 50MB[1]。',
        model: 'deepseek-flash',
        reasoning: '',
        usage: { promptTokens: 9, completionTokens: 5, totalTokens: 14 }
      })
    })
    const emptyReasoning = await withoutReasoning.generate({
      question: '上传上限是多少',
      evidence,
      grounded: true,
      signal: new AbortController().signal,
      onDelta: () => undefined
    })
    expect(emptyReasoning.reasoning).toBeUndefined()
  })

  it('provider 失败向上抛错，不静默成功、不编造 usage', async () => {
    const generator = new RealLlmGenerator({
      config: makeConfig(),
      invoke: async () => {
        throw new Error('llm_provider_http_500')
      }
    })

    await expect(
      generator.generate({
        question: '上传上限是多少',
        evidence,
        grounded: true,
        signal: new AbortController().signal,
        onDelta: () => undefined
      })
    ).rejects.toThrow('llm_provider_http_500')
  })

  it('中止时返回 aborted=true 并保留已输出文本，usage 诚实置 unknown', async () => {
    const controller = new AbortController()
    const generator = new RealLlmGenerator({
      config: makeConfig(),
      invoke: async (options) => {
        options.onDelta?.('部分答案')
        controller.abort()
        throw new Error('AbortError')
      }
    })

    const result = await generator.generate({
      question: '上传上限是多少',
      evidence,
      grounded: true,
      signal: controller.signal,
      onDelta: () => undefined
    })

    expect(result.aborted).toBe(true)
    expect(result.text).toBe('部分答案')
    expect(result.usage).toEqual({ input: null, output: null, total: null, source: 'unknown' })
  })

  it('未配置 provider 时拒绝进入真实生成路径', async () => {
    const unconfigured = parseLlmProviderConfig({})
    const generator = new RealLlmGenerator({ config: unconfigured })

    await expect(
      generator.generate(makeInput(evidence, new AbortController().signal))
    ).rejects.toBeInstanceOf(LlmProviderNotConfiguredError)
  })

  it('空输入问题直接拒绝，不调用 provider', async () => {
    const generator = new RealLlmGenerator({
      config: makeConfig(),
      invoke: async () => {
        throw new Error('不应被调用')
      }
    })

    await expect(
      generator.generate({
        question: '   ',
        evidence,
        grounded: true,
        signal: new AbortController().signal,
        onDelta: () => undefined
      })
    ).rejects.toBeInstanceOf(LlmEmptyQuestionError)
  })

  it('provider 返回空正文时按空答案失败，不兜底编造', async () => {
    const generator = new RealLlmGenerator({
      config: makeConfig(),
      invoke: stubInvoke({ text: '', model: 'deepseek-flash', reasoning: '', usage: { promptTokens: 8, completionTokens: 0, totalTokens: 8 } })
    })

    await expect(
      generator.generate({
        question: '上传上限是多少',
        evidence,
        grounded: true,
        signal: new AbortController().signal,
        onDelta: () => undefined
      })
    ).rejects.toBeInstanceOf(LlmEmptyAnswerError)
  })
})

describe('LlmService 默认/降级选择逻辑', () => {
  function stubGenerator(name: string): AnswerGenerator {
    return {
      async generate() {
        return {
          text: name,
          model: name,
          usage: { input: null, output: null, total: null, source: 'unknown' },
          ttftMs: null,
          chunks: 0,
          genMs: 0,
          aborted: false
        }
      }
    }
  }

  function buildService(providerConfigured: boolean) {
    const real = stubGenerator('real-llm')
    const extractive = stubGenerator('extractive-evidence')
    const fixture = stubGenerator('fixture-llm')
    return { service: new LlmService({ real, extractive, fixture, providerConfigured }), real, extractive, fixture }
  }

  it('已配置：缺省走 real；显式 extractive/fixture/real 各自命中', () => {
    const { service, real, extractive, fixture } = buildService(true)
    expect(service.generatorFor(null)).toBe(real)
    expect(service.generatorFor(undefined)).toBe(real)
    expect(service.generatorFor('real')).toBe(real)
    expect(service.generatorFor('extractive')).toBe(extractive)
    expect(service.generatorFor('fixture')).toBe(fixture)
  })

  it('未配置：缺省诚实降级到 extractive；显式 fixture 仍走脚本回退', () => {
    const { service, extractive, fixture } = buildService(false)
    expect(service.generatorFor(null)).toBe(extractive)
    expect(service.generatorFor('fixture')).toBe(fixture)
  })
})

describe('真实 provider 实录（guard-skip：无密钥环境跳过，不阻塞全量）', () => {
  const providerConfig = resolveLlmProviderConfig()
  const ready = providerConfig.configured && (!process.env.KORE_PROVIDER_ENV_FILE || existsSync(process.env.KORE_PROVIDER_ENV_FILE))

  it.runIf(ready)('真实生成「上传上限是多少」，记录真实 model/usage/ttftMs（脱敏）', async () => {
    const generator = new RealLlmGenerator({ config: providerConfig })
    const evidence = [
      makeEvidence(1, makeCandidate({ content: '产品文档上传单文件上限为 50MB；超过上限需拆分后上传。' }))
    ]
    const deltas: string[] = []

    const result = await generator.generate({
      question: '上传上限是多少',
      evidence,
      grounded: true,
      signal: new AbortController().signal,
      onDelta: (text) => deltas.push(text)
    })

    // 仅输出脱敏指标：不打印密钥、baseUrl 完整地址。
    console.log('[REAL-LLM]', JSON.stringify({
      model: result.model,
      usage: result.usage,
      ttftMs: result.ttftMs,
      genMs: result.genMs,
      chunks: result.chunks,
      chars: [...result.text].length,
      reasoningChars: result.reasoning ? [...result.reasoning].length : 0,
      answerExcerpt: result.text.slice(0, 80)
    }))

    expect(result.text.length).toBeGreaterThan(0)
    expect(result.model).toBeTruthy()
    expect(result.usage.source).toBe('provider')
  })
})
