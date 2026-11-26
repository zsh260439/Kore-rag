import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchKbDetail, fetchKnowledgeBases } from './knowledge'

function stubFetch(handler: (url: string) => Promise<{ ok: boolean; status?: number; json: () => Promise<unknown> }>) {
  vi.stubGlobal('fetch', vi.fn((url: string) => handler(url)))
}

afterEach(() => vi.unstubAllGlobals())

const kb = { id: 'kb-1', name: '知识库1', status: 'active', createdAt: 't1', updatedAt: 't2' }

describe('KB-API-001 KB 列表', () => {
  it('解析真实 KB 列表', async () => {
    stubFetch(async () => ({ ok: true, json: async () => ({ ok: true, knowledgeBases: [kb] }) }))

    const result = await fetchKnowledgeBases()

    expect(result.ok).toBe(true)
    expect(result.knowledgeBases).toEqual([kb])
  })

  it('端点返回非 2xx 时诚实回退为空列表', async () => {
    stubFetch(async () => ({ ok: false, status: 404, json: async () => ({ ok: false }) }))

    const result = await fetchKnowledgeBases()

    expect(result).toEqual({ ok: false, knowledgeBases: [] })
  })
})

describe('KB-API-002 单 KB 详情', () => {
  it('并行解析统计与文档列表', async () => {
    stubFetch(async (url) => {
      if (url.endsWith('/stats')) {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            kbId: 'kb-1',
            documentCount: 1,
            chunkCount: 2,
            indexVersionCount: 0,
            documents: { indexed: 1, processing: 0, failed: 0, deleted: 0 },
            indexVersions: [],
          }),
        }
      }
      return { ok: true, json: async () => ({ ok: true, documents: [{ id: 'd-1' }] }) }
    })

    const result = await fetchKbDetail('kb-1')

    expect(result.ok).toBe(true)
    expect(result.stats?.kbId).toBe('kb-1')
    expect(result.documents).toEqual([{ id: 'd-1' }])
  })

  it('网络异常时不抛出，两侧回退', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))

    const result = await fetchKbDetail('kb-1')

    expect(result.ok).toBe(false)
    expect(result.stats).toBeNull()
    expect(result.documents).toEqual([])
  })
})
