import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchConsoleStats } from './kb-stats'

function stubFetch(handler: (url: string) => Promise<{ ok: boolean; status?: number; json: () => Promise<unknown> }>) {
  vi.stubGlobal('fetch', vi.fn((url: string) => handler(url)))
}

afterEach(() => vi.unstubAllGlobals())

const stats = {
  ok: true,
  knowledgeBaseCount: 1,
  documentCount: 30,
  chunkCount: 30,
  indexVersionCount: 1,
  documents: { indexed: 30, processing: 0, failed: 0 },
  generatedAt: '2026-11-29T06:30:46.373Z',
}

describe('KB-API-005 聚合看板统计', () => {
  it('字段完整时返回真实统计', async () => {
    stubFetch(async () => ({ ok: true, json: async () => stats }))

    const result = await fetchConsoleStats()

    expect(result.ok).toBe(true)
    expect(result.stats).toEqual({
      knowledgeBaseCount: 1,
      documentCount: 30,
      chunkCount: 30,
      indexVersionCount: 1,
      documents: { indexed: 30, processing: 0, failed: 0 },
      generatedAt: '2026-11-29T06:30:46.373Z',
    })
  })

  it('缺少计数字段时返回 null，不用 0 冒充', async () => {
    const { documentCount: _missing, ...partial } = stats
    stubFetch(async () => ({ ok: true, json: async () => partial }))

    const result = await fetchConsoleStats()

    expect(result).toEqual({ ok: false, stats: null })
  })

  it('端点非 2xx 时返回 null', async () => {
    stubFetch(async () => ({ ok: false, status: 500, json: async () => ({ ok: false }) }))

    expect(await fetchConsoleStats()).toEqual({ ok: false, stats: null })
  })

  it('网络异常时返回 null，不抛出', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))

    expect(await fetchConsoleStats()).toEqual({ ok: false, stats: null })
  })

  it('计数字段类型不对时返回 null，不把字符串当数字', async () => {
    stubFetch(async () => ({ ok: true, json: async () => ({ ...stats, documentCount: '30' }) }))

    expect(await fetchConsoleStats()).toEqual({ ok: false, stats: null })
  })

  it('documents 缺子字段时返回 null', async () => {
    stubFetch(async () => ({
      ok: true,
      json: async () => ({ ...stats, documents: { indexed: 30 } }),
    }))

    expect(await fetchConsoleStats()).toEqual({ ok: false, stats: null })
  })
})
