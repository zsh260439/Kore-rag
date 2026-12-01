import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildKbIndex,
  createKnowledgeBase,
  deleteKnowledgeBase,
  documentFileUrl,
  fetchKbDetail,
  fetchKbStats,
  fetchKbTrash,
  fetchKnowledgeBases,
  deleteDocument,
  restoreDocument,
  searchKb,
  updateKnowledgeBase,
  uploadDocument,
} from './knowledge'
import { clearKnowledgeCache } from './knowledge-cache'

function stubFetch(handler: (url: string) => Promise<{ ok: boolean; status?: number; json: () => Promise<unknown> }>) {
  vi.stubGlobal('fetch', vi.fn((url: string) => handler(url)))
}

// 读缓存是模块级的，用例之间必须清掉，否则上一个 stub 的成功结果会串到下一个用例
afterEach(() => {
  vi.unstubAllGlobals()
  clearKnowledgeCache()
})

const kb = {
  id: 'kb-1',
  name: '知识库1',
  description: null,
  status: 'active',
  createdAt: 't1',
  updatedAt: 't2',
}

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

describe('KB-API-003 单 KB 统计', () => {
  it('请求 stats 端点并解析真实统计', async () => {
    stubFetch(async (url) => {
      expect(url).toContain('/api/knowledge-bases/kb-1/stats')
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
    })

    const result = await fetchKbStats('kb-1')

    expect(result?.documentCount).toBe(1)
    expect(result?.chunkCount).toBe(2)
  })

  it('端点异常时返回 null', async () => {
    stubFetch(async () => ({ ok: false, status: 404, json: async () => ({ ok: false }) }))

    expect(await fetchKbStats('missing')).toBeNull()
  })

  it('透传索引版本的 manifest 快照，供详情页渲染索引配置', async () => {
    const manifest = {
      parser: '按扩展名匹配',
      chunkStrategy: 'heading_recursive',
      chunkSize: 1400,
      chunkOverlap: 0,
      embeddingModel: null,
      embeddingDimensions: null,
      distanceMetric: 'cosine',
    }
    stubFetch(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        kbId: 'kb-1',
        documentCount: 1,
        chunkCount: 2,
        indexVersionCount: 1,
        documents: { indexed: 1, processing: 0, failed: 0, deleted: 0 },
        indexVersions: [
          {
            id: 'iv-1',
            label: 'v1',
            createdAt: '2026-11-21T00:00:00.000Z',
            documentCount: 1,
            chunkCount: 2,
            status: 'ready',
            manifest,
          },
        ],
        averageChunks: 2,
        readyPercent: 100,
      }),
    }))

    const result = await fetchKbStats('kb-1')

    // 锁「字段不被 API 层吃掉」：漏了 manifest，详情页六项会全部退化成「—」，
    // 而组件测试用的是手写 fixture，抓不到这一层。
    expect(result?.indexVersions[0].manifest).toEqual(manifest)
  })
})

describe('KB-API-004 KB 写操作', () => {
  it('创建知识库：POST /api/knowledge-bases 并解析新 KB', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init })
        return { ok: true, status: 201, json: async () => ({ ok: true, knowledgeBase: kb }) }
      }),
    )

    const result = await createKnowledgeBase('  知识库1  ', '  冷链规范  ')

    expect(calls[0].url).toContain('/api/knowledge-bases')
    expect(calls[0].init?.method).toBe('POST')
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ name: '知识库1', description: '冷链规范' })
    expect(result).toEqual({ ok: true, knowledgeBase: kb })
  })

  it('编辑：PATCH 单 KB 同时提交名称与描述并解析返回行', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init })
        return { ok: true, status: 200, json: async () => ({ ok: true, knowledgeBase: { ...kb, name: '新名字' } }) }
      }),
    )

    const result = await updateKnowledgeBase('kb-1', { name: ' 新名字 ', description: ' 新描述 ' })

    expect(calls[0].url).toContain('/api/knowledge-bases/kb-1')
    expect(calls[0].init?.method).toBe('PATCH')
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ name: '新名字', description: '新描述' })
    expect(result.ok).toBe(true)
    expect(result.ok && result.knowledgeBase.name).toBe('新名字')
  })

  it('清空描述：显式提交 null，不省略字段', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init })
        return { ok: true, status: 200, json: async () => ({ ok: true, knowledgeBase: kb }) }
      }),
    )

    await updateKnowledgeBase('kb-1', { description: null })

    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ description: null })
  })

  it('删除：DELETE 单 KB，404 时保留真实错误码', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init })
        return {
          ok: false,
          status: 404,
          json: async () => ({ ok: false, status: 404, code: 'NOT_FOUND', message: '知识库或文档不存在' }),
        }
      }),
    )

    const result = await deleteKnowledgeBase('missing')

    expect(calls[0].url).toContain('/api/knowledge-bases/missing')
    expect(calls[0].init?.method).toBe('DELETE')
    expect(result).toEqual({ ok: false, status: 404, code: 'NOT_FOUND', message: '知识库或文档不存在' })
  })

  it('上传文档：以原始字节 POST documents/upload，文件名走查询串', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init })
        return {
          ok: true,
          status: 201,
          json: async () => ({
            ok: true,
            document: { id: 'doc-9', name: '手册.pdf' },
            indexing: {
              status: 'indexed',
              chunks: 3,
              embeddedChunks: 3,
              embeddingError: null,
              blockTypes: ['paragraph'],
              sourceKind: 'spec',
              reason: null,
            },
          }),
        }
      }),
    )

    const file = new File(['# 手册'], '手册.pdf', { type: 'application/pdf' })
    const result = await uploadDocument('kb-1', file)

    expect(calls[0].url).toContain('/api/knowledge-bases/kb-1/documents/upload')
    expect(calls[0].url).toContain(`name=${encodeURIComponent('手册.pdf')}`)
    expect(calls[0].init?.method).toBe('POST')
    expect((calls[0].init?.headers as Record<string, string>)['Content-Type']).toBe('application/octet-stream')
    expect(calls[0].init?.body).toBe(file)
    expect(result.ok).toBe(true)
  })

  it('触发索引：POST index-versions，501 时透传 INDEX_BUILD_PENDING', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 501,
        json: async () => ({ ok: false, status: 501, code: 'INDEX_BUILD_PENDING', message: '管线未接入' }),
      })),
    )

    const result = await buildKbIndex('kb-1')

    expect(result).toEqual({ ok: false, status: 501, code: 'INDEX_BUILD_PENDING', message: '管线未接入' })
  })

  it('网络异常时返回可展示的失败结果，不抛出', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))

    const result = await buildKbIndex('kb-1')

    expect(result.ok).toBe(false)
    expect(result.ok === false && result.message).toBe('网络异常，操作未提交')
  })

  it('服务端返回非 2xx 但无 ok 字段时，如实回退为通用失败，不冒充成功', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 502, json: async () => ({}) })),
    )

    const result = await deleteKnowledgeBase('kb-1')

    expect(result).toEqual({
      ok: false,
      status: 502,
      code: 'PROVIDER_ERROR',
      message: '服务端未返回原因',
    })
  })

  it('非 2xx 即使响应体自称 ok=true 也不冒充成功', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 500,
        json: async () => ({ ok: true, knowledgeBase: kb }),
      })),
    )

    const result = await createKnowledgeBase('新库')

    expect(result).toEqual({
      ok: false,
      status: 500,
      code: 'PROVIDER_ERROR',
      message: '服务端未返回原因',
    })
  })

  it('响应不是合法 JSON 时保留真实 HTTP 状态，不误报为网络异常', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 502,
        json: async () => {
          throw new SyntaxError('Unexpected token <')
        },
      })),
    )

    const result = await buildKbIndex('kb-1')

    expect(result).toEqual({
      ok: false,
      status: 502,
      code: 'PROVIDER_ERROR',
      message: '服务端响应不是合法 JSON',
    })
  })
})

describe('KB-API-005 回收站 / 文档删除 / 恢复 / 命中测试', () => {
  function recordCalls(payload: unknown) {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init })
        return { ok: true, status: 200, json: async () => payload }
      }),
    )
    return calls
  }

  it('回收站：GET /trash 并解析 documents', async () => {
    const trash = { id: 'd-9', name: '旧规范.md', chunkCount: 4, deletedAt: 't3' }
    const calls = recordCalls({ ok: true, documents: [trash] })

    const result = await fetchKbTrash('kb-1')

    expect(calls[0].url).toContain('/api/knowledge-bases/kb-1/trash')
    expect(calls[0].init?.method).toBeUndefined()
    expect(result).toEqual({ ok: true, documents: [trash] })
  })

  it('软删文档：DELETE /documents/:id，ID 编码后拼接', async () => {
    const calls = recordCalls({ ok: true, documentId: 'd 1', deleted: true })

    const result = await deleteDocument('kb-1', 'd 1')

    expect(calls[0].url).toContain('/api/knowledge-bases/kb-1/documents/d%201')
    expect(calls[0].init?.method).toBe('DELETE')
    expect(result.ok).toBe(true)
  })

  it('恢复：POST /documents/:id/restore，不是 DELETE', async () => {
    const calls = recordCalls({ ok: true, documentId: 'd-1', restored: true })

    await restoreDocument('kb-1', 'd-1')

    expect(calls[0].url).toContain('/api/knowledge-bases/kb-1/documents/d-1/restore')
    expect(calls[0].init?.method).toBe('POST')
  })

  it('命中测试：POST /search 提交去空白 query 与 topK', async () => {
    const calls = recordCalls({ ok: true, query: '温控', hits: [] })

    const result = await searchKb('kb-1', { query: '  温控  ', topK: 5 })

    expect(calls[0].url).toContain('/api/knowledge-bases/kb-1/search')
    expect(calls[0].init?.method).toBe('POST')
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ query: '温控', topK: 5 })
    expect(result).toEqual({ ok: true, query: '温控', hits: [] })
  })

  it('命中测试：rewrite 开关透传到请求体', async () => {
    const calls = recordCalls({ ok: true, query: '温控', hits: [] })

    await searchKb('kb-1', { query: '温控', topK: 5, rewrite: false })

    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      query: '温控',
      topK: 5,
      rewrite: false,
    })
  })
})

describe('KB-API-006 原文件地址', () => {
  it('默认拼接后端绝对地址，避免同源相对路径打到前端端口 404', () => {
    const url = documentFileUrl('kb-1', 'd 1')

    expect(url).toMatch(/^https?:\/\/[^/]+\/api\/knowledge-bases\/kb-1\/documents\/d%201\/file$/)
    expect(url).not.toMatch(/^\/api\//)
  })

  it('下载模式追加 download=1，仍保持绝对地址', () => {
    const url = documentFileUrl('kb-1', 'd-1', true)

    expect(url).toMatch(/\/api\/knowledge-bases\/kb-1\/documents\/d-1\/file\?download=1$/)
    expect(url).not.toMatch(/^\/api\//)
  })
})
