import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Server } from 'node:http'
import { createChatModule } from '../src/modules/chat/chat.module.js'
import { createHttpServer } from '../src/bootstrap/http.adapter.js'
import type { KnowledgeController } from '../src/modules/knowledge/knowledge.controller.js'
import { createGenerator } from './fixtures/generator.js'
import { CORPUS } from './fixtures/corpus.js'

const ok = { status: 200, body: { ok: true }, contentType: 'application/json' } as const
const KB_ID = '11111111-1111-4111-8111-111111111111'
const DOC_ID = '22222222-2222-4222-8222-222222222222'

const stub = {
  listTrash: vi.fn(async () => ok),
  deleteDocument: vi.fn(async () => ok),
  restoreDocument: vi.fn(async () => ok),
  search: vi.fn(async () => ok),
  updateKb: vi.fn(async () => ok),
  uploadDocument: vi.fn(async () => ok)
}

describe('KNOWLEDGE-ROUTE-001 新增端点路由', () => {
  let server: Server
  let baseUrl: string

  beforeAll(() => {
    const module = createChatModule({ corpus: CORPUS, generator: createGenerator(['ok']) })
    server = createHttpServer(
      module.controller,
      stub as unknown as KnowledgeController
    )
    server.listen(0)
    const address = server.address()
    if (address === null || typeof address === 'string') throw new Error('测试端口未分配')
    baseUrl = `http://127.0.0.1:${address.port}`
  })

  afterAll(() => {
    server.close()
  })

  async function send(method: string, path: string, body?: unknown): Promise<number> {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
    return res.status
  }

  it('PATCH 单 KB 走 updateKb，不是已删除的 renameKb', async () => {
    expect(await send('PATCH', `/api/knowledge-bases/${KB_ID}`, { description: '描述' })).toBe(200)
    expect(stub.updateKb).toHaveBeenCalledWith(KB_ID, { description: '描述' })
  })

  it('documents/upload 是动作段而不是文档 ID：不能被 UUID 校验吞掉，且收原始字节', async () => {
    const res = await fetch(
      `${baseUrl}/api/knowledge-bases/${KB_ID}/documents/upload?name=${encodeURIComponent('a.md')}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: Buffer.from('# 标题\n\n正文', 'utf8')
      }
    )
    expect(res.status).toBe(200)
    expect(stub.uploadDocument).toHaveBeenCalledWith(KB_ID, 'a.md', Buffer.from('# 标题\n\n正文', 'utf8'))
  })

  it('GET trash / DELETE document / POST restore 各自命中，不互相吞路由', async () => {
    expect(await send('GET', `/api/knowledge-bases/${KB_ID}/trash`)).toBe(200)
    expect(stub.listTrash).toHaveBeenCalledWith(KB_ID)

    expect(await send('DELETE', `/api/knowledge-bases/${KB_ID}/documents/${DOC_ID}`)).toBe(200)
    expect(stub.deleteDocument).toHaveBeenCalledWith(KB_ID, DOC_ID)

    expect(await send('POST', `/api/knowledge-bases/${KB_ID}/documents/${DOC_ID}/restore`, {})).toBe(200)
    expect(stub.restoreDocument).toHaveBeenCalledWith(KB_ID, DOC_ID)
    expect(stub.deleteDocument).toHaveBeenCalledTimes(1)
  })

  it('POST search 透传请求体', async () => {
    expect(await send('POST', `/api/knowledge-bases/${KB_ID}/search`, { query: '温控', topK: 3 })).toBe(200)
    expect(stub.search).toHaveBeenCalledWith(KB_ID, { query: '温控', topK: 3 })
  })

  it('非法 UUID 在入口返回 400，不落到 SQL 变成 500', async () => {
    const trashCalls = stub.listTrash.mock.calls.length
    const deleteCalls = stub.deleteDocument.mock.calls.length
    expect(await send('GET', '/api/knowledge-bases/not-a-uuid/trash')).toBe(400)
    expect(await send('DELETE', `/api/knowledge-bases/${KB_ID}/documents/not-a-uuid`)).toBe(400)
    expect(stub.listTrash.mock.calls.length).toBe(trashCalls)
    expect(stub.deleteDocument.mock.calls.length).toBe(deleteCalls)
  })
})
