import { afterEach, describe, expect, it, vi } from 'vitest'
import { createKnowledgeBase } from '@/api/knowledge'
import { fetchConsoleStats } from '@/api/kb-stats'

afterEach(() => vi.unstubAllGlobals())

describe('KNOWLEDGE-API-BOUNDARY-001 外部响应边界', () => {
  it('控制台统计 documents 为 null 时返回 null，不抛异常', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          knowledgeBaseCount: 1,
          documentCount: 30,
          chunkCount: 30,
          indexVersionCount: 1,
          documents: null,
          generatedAt: '2026-11-29T06:30:46.373Z',
        }),
      })),
    )

    expect(await fetchConsoleStats()).toEqual({ ok: false, stats: null })
  })

  it('写操作响应体为 null 时返回失败，不抛异常', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => null,
      })),
    )

    expect(await createKnowledgeBase('新库')).toEqual({
      ok: false,
      status: 200,
      code: 'PROVIDER_ERROR',
      message: '服务端响应为空',
    })
  })
})
