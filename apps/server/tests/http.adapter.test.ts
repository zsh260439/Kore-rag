import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import { createChatModule } from '../src/http/chat.module.js'
import { createHttpServer } from '../src/http/http.adapter.js'
import { createGenerator } from './fixtures/generator.js'
import { CORPUS } from './fixtures/corpus.js'

describe('T-13 HTTP 适配器往返', () => {
  let server: Server
  let baseUrl: string

  beforeAll(() => {
    const module = createChatModule({
      corpus: CORPUS,
      generator: createGenerator(['按规范，冷链药品运输温度应保持在 2-8 摄氏度[1]。'])
    })
    server = createHttpServer(module.controller)
    server.listen(0)
    const address = server.address()
    if (address === null || typeof address === 'string') throw new Error('测试端口未分配')
    baseUrl = `http://127.0.0.1:${address.port}`
  })

  afterAll(() => {
    server.close()
  })

  async function postJson(path: string, body: unknown): Promise<{ status: number; body: any; contentType: string | null }> {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    const contentType = res.headers.get('content-type')
    const text = await res.text()
    const isJson = contentType?.includes('application/json') === true
    return { status: res.status, body: isJson ? JSON.parse(text) : text, contentType }
  }

  it('POST 消息 → 201 快照；GET /runs/:id 返回终态 payload', async () => {
    const sent = await postJson('/api/conversations/conv-http/messages', {
      clientMessageId: 'msg-http-1',
      query: '冷链药品运输温度要求',
      kbIds: ['kb-1'],
      documentIds: [],
      attachments: [],
      clientConfigVersion: 12
    })
    expect(sent.status).toBe(201)
    const runId = sent.body.snapshot.runId

    const res = await fetch(`${baseUrl}/api/runs/${runId}`)
    expect(res.status).toBe(200)
    const found = (await res.json()) as { payload: { trace: { status: string; ans: string } } }
    expect(found.payload.trace.status).toBe('ok')
    expect(found.payload.trace.ans).toContain('2-8')
  })

  it('POST /api/chat/stream 返回 NDJSON：行可解析，末事件为终态', async () => {
    const sent = await postJson('/api/conversations/conv-stream/messages', {
      clientMessageId: 'msg-stream-1',
      query: '冷链药品运输温度要求',
      kbIds: ['kb-1'],
      documentIds: [],
      attachments: [],
      clientConfigVersion: 12
    })
    const runId = sent.body.snapshot.runId

    const stream = await postJson('/api/chat/stream', { runId })
    expect(stream.status).toBe(200)
    expect(stream.contentType).toContain('application/x-ndjson')
    const lines = String(stream.body).trim().split('\n').map((line) => JSON.parse(line))
    expect(lines[0].type).toBe('run.accepted')
    expect(['run.completed', 'run.failed', 'run.cancelled']).toContain(lines.at(-1)?.type)
  })

  it('取消未知 run 与查询未知 run 均返回 404；未知路由 404 NOT_FOUND', async () => {
    const cancel = await postJson('/api/runs/run-missing/cancel', {})
    expect(cancel.status).toBe(404)
    expect(cancel.body.code).toBe('RUN_NOT_FOUND')

    const missing = await fetch(`${baseUrl}/api/runs/run-missing`)
    expect(missing.status).toBe(404)

    const unknown = await fetch(`${baseUrl}/api/unknown-route`)
    expect(unknown.status).toBe(404)
    const unknownBody = (await unknown.json()) as { code: string }
    expect(unknownBody.code).toBe('NOT_FOUND')
  })
})
