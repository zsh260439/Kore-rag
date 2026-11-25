import { afterEach, describe, expect, it, vi } from 'vitest'
import { createNullEmbeddingPort } from '../src/modules/llm/embedding/embedding.port.js'
import { resolveEmbeddingEnv } from '../src/modules/llm/embedding/embedding-env.js'
import { createHttpEmbeddingPort, EmbeddingProviderError } from '../src/modules/llm/embedding/http-embedding-port.js'

const COMPLETE_ENV = {
  EMBEDDING_API_KEY: 'test-key',
  EMBEDDING_BASE_URL: 'https://example.test/v1/embeddings/',
  EMBEDDING_MODEL: 'test-embedding-model',
  EMBEDDING_DIMENSIONS: '4'
}

describe('A 分区 embedding 端口', () => {
  it('null 实现：available=false，向量接口一律返回 null，不编造向量', async () => {
    const port = createNullEmbeddingPort()
    expect(port.available).toBe(false)
    expect(port.dimensions).toBeNull()
    expect(await port.embed('任意文本')).toBeNull()
    expect(await port.embedMany(['a', 'b'])).toBeNull()
  })

  it('resolveEmbeddingEnv：配置齐全时解析模型 / 维度 / BaseURL（去掉 embeddings 后缀）', () => {
    const env = resolveEmbeddingEnv(COMPLETE_ENV as NodeJS.ProcessEnv)
    expect(env.available).toBe(true)
    expect(env.model).toBe('test-embedding-model')
    expect(env.dimensions).toBe(4)
    expect(env.baseUrl).toBe('https://example.test/v1')
  })

  it('resolveEmbeddingEnv：缺密钥 / 维度非法时退回不可用配置', () => {
    expect(resolveEmbeddingEnv({ EMBEDDING_MODEL: 'm' } as NodeJS.ProcessEnv).available).toBe(false)
    expect(
      resolveEmbeddingEnv({ ...COMPLETE_ENV, EMBEDDING_DIMENSIONS: '0' } as NodeJS.ProcessEnv).available
    ).toBe(false)
  })

  describe('http 端口（mock fetch）', () => {
    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it('批量向量化按 index 排序等长同序返回，维度与配置一致', async () => {
      let capturedBody: string | undefined
      const fetchMock = vi.fn(async (_url: string, init?: { body: string }) => {
        capturedBody = init?.body
        return {
          ok: true,
          json: async () => ({
            data: [
              { index: 1, embedding: [0, 0, 0, 1] },
              { index: 0, embedding: [1, 0, 0, 0] }
            ]
          })
        }
      })
      vi.stubGlobal('fetch', fetchMock)

      const port = createHttpEmbeddingPort(resolveEmbeddingEnv(COMPLETE_ENV as NodeJS.ProcessEnv))
      const vectors = await port.embedMany(['第一段', '第二段'])
      expect(vectors).toEqual([[1, 0, 0, 0], [0, 0, 0, 1]])
      const body = JSON.parse(capturedBody ?? '{}')
      expect(body.model).toBe('test-embedding-model')
      expect(body.dimensions).toBe(4)
      expect(body.input).toEqual(['第一段', '第二段'])
    })

    it('返回条数与入参不一致时抛 provider 异常，不按位置静默回填', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: [{ index: 0, embedding: [1, 0, 0, 0] }] }) })))
      const port = createHttpEmbeddingPort(resolveEmbeddingEnv(COMPLETE_ENV as NodeJS.ProcessEnv))
      await expect(port.embedMany(['a', 'b'])).rejects.toBeInstanceOf(EmbeddingProviderError)
    })

    it('HTTP 非 2xx 抛 provider 异常', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) })))
      const port = createHttpEmbeddingPort(resolveEmbeddingEnv(COMPLETE_ENV as NodeJS.ProcessEnv))
      await expect(port.embed('x')).rejects.toBeInstanceOf(EmbeddingProviderError)
    })
  })
})
