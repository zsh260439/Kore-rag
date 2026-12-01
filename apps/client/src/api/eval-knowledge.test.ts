import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadEvalKnowledge } from './eval-knowledge'
import { clearKnowledgeCache } from './knowledge-cache'

const kb = {
  id: 'kb-1',
  name: '示例库',
  status: 'active',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z'
}

const doc = {
  id: 'd1',
  knowledgeBaseId: 'kb-1',
  name: '规范.md',
  ext: 'md',
  status: 'indexed',
  chunkCount: 7,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z'
}

const stats = {
  kbId: 'kb-1',
  documentCount: 1,
  chunkCount: 7,
  indexVersionCount: 1,
  documents: { indexed: 1, processing: 0, failed: 0, deleted: 0 },
  indexVersions: [
    {
      id: 'iv-1',
      label: 'kore-v1',
      createdAt: '2026-11-02T00:00:00.000Z',
      documentCount: 1,
      chunkCount: 7,
      status: 'ready'
    }
  ]
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  clearKnowledgeCache()
})

describe('EVAL-KNOWLEDGE-001 文档库与索引版本真实取数', () => {
  it('选中第一个 KB 后并行取统计与文档，返回真实名称与片段数', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (input: string) => {
      calls.push(input)
      if (input.endsWith('/api/knowledge-bases')) {
        return jsonResponse({ ok: true, knowledgeBases: [kb] })
      }
      if (input.endsWith('/stats')) return jsonResponse({ ok: true, ...stats })
      return jsonResponse({ ok: true, documents: [doc] })
    })

    const result = await loadEvalKnowledge()
    expect(result.kb).toEqual(kb)
    expect(result.documents.map((item) => item.name)).toEqual(['规范.md'])
    expect(result.documents[0].chunkCount).toBe(7)
    expect(result.indexVersions.map((item) => item.label)).toEqual(['kore-v1'])
    expect(calls.some((url) => url.endsWith('/api/knowledge-bases/kb-1/stats'))).toBe(true)
    expect(calls.some((url) => url.endsWith('/api/knowledge-bases/kb-1/documents'))).toBe(true)
  })

  it('没有 KB 时返回空结果，不伪造数据', async () => {
    vi.stubGlobal('fetch', async () => jsonResponse({ ok: true, knowledgeBases: [] }))
    const result = await loadEvalKnowledge()
    expect(result).toEqual({ kb: null, documents: [], indexVersions: [] })
  })

  it('端点不可达时返回空结果而非抛出', async () => {
    vi.stubGlobal('fetch', async () => new Response('boom', { status: 500 }))
    const result = await loadEvalKnowledge()
    expect(result).toEqual({ kb: null, documents: [], indexVersions: [] })
  })
})
