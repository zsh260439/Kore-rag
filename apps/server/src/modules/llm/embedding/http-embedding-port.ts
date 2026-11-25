import type { EmbeddingEnv } from './embedding-env.js'
import type { EmbeddingPort } from './embedding.port.js'

/** 空文本占位串：部分供应商拒绝空字符串入参，但位置契约不能因此被破坏。 */
const BLANK_TEXT_PLACEHOLDER = '（空内容）'
const REQUEST_TIMEOUT_MS = 30_000

/** provider 请求/响应异常；调用方可据此把向量通道降级为空返回，不做第二轮检索。 */
export class EmbeddingProviderError extends Error {
  constructor(message: string, override readonly cause?: unknown) {
    super(message)
    this.name = 'EmbeddingProviderError'
  }
}

interface EmbeddingResponseEntry {
  index?: number
  embedding: number[]
}

interface EmbeddingResponse {
  data?: EmbeddingResponseEntry[]
}

/**
 * OpenAI 兼容 /embeddings 客户端（无第三方 SDK 依赖，走全局 fetch）。
 * 模型 / 维度 / BaseURL 全部来自环境配置；指纹标识向量空间，入库与检索两侧共用。
 */
export function createHttpEmbeddingPort(env: EmbeddingEnv): EmbeddingPort {
  const fingerprint = `${env.model}:${env.dimensions}`

  async function embedMany(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return []

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    try {
      const response = await fetch(`${env.baseUrl}/embeddings`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.apiKey}`
        },
        body: JSON.stringify({
          model: env.model,
          input: texts.map((item) => item.trim() || BLANK_TEXT_PLACEHOLDER),
          dimensions: env.dimensions,
          encoding_format: 'float'
        })
      })

      if (!response.ok) {
        throw new EmbeddingProviderError(`embedding provider HTTP ${response.status}`)
      }

      const payload = (await response.json()) as EmbeddingResponse
      const entries = payload.data ?? []
      if (entries.length !== texts.length) {
        throw new EmbeddingProviderError(`embedding 返回条数 ${entries.length} 与入参 ${texts.length} 不一致`)
      }

      const ordered = [...entries].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      return ordered.map((entry, i) => {
        const vector = entry.embedding
        if (vector.length !== env.dimensions) {
          throw new EmbeddingProviderError(`第 ${i} 条向量维度 ${vector.length} 与配置维度 ${env.dimensions} 不一致`)
        }
        return vector
      })
    } catch (error) {
      if (error instanceof EmbeddingProviderError) throw error
      throw new EmbeddingProviderError('embedding provider 请求失败', error)
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    available: true,
    fingerprint,
    model: env.model,
    dimensions: env.dimensions,
    async embed(text: string) {
      const [vector] = await embedMany([text])
      return vector ?? null
    },
    async embedMany(texts: string[]) {
      return embedMany(texts)
    }
  }
}
