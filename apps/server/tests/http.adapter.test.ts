import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import { createChatModule } from '../src/modules/chat/chat.module.js'
import { createHttpServer } from '../src/bootstrap/http.adapter.js'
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

describe('T-12 HTTP 适配器往返：会话历史、run 列表与附件上传', () => {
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

  async function postJson(path: string, body: unknown): Promise<{ status: number; body: any }> {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null }
  }

  async function getJson(path: string): Promise<{ status: number; body: any }> {
    const res = await fetch(`${baseUrl}${path}`)
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null }
  }

  it('发送一条消息后：会话列表、会话消息、run 列表均可读回', async () => {
    const sent = await postJson('/api/conversations/conv-history/messages', {
      clientMessageId: 'msg-history-1',
      query: '冷链药品运输温度要求',
      kbIds: ['kb-1'],
      documentIds: [],
      attachments: [],
      clientConfigVersion: 12
    })
    expect(sent.status).toBe(201)

    const conversations = await getJson('/api/conversations')
    expect(conversations.status).toBe(200)
    expect(conversations.body.conversations).toHaveLength(1)
    expect(conversations.body.conversations[0]).toMatchObject({
      conversationId: 'conv-history',
      processKind: 'dots',
      lastStatus: 'ok',
      runCount: 1
    })

    const messages = await getJson('/api/conversations/conv-history/messages')
    expect(messages.status).toBe(200)
    expect(messages.body.messages).toHaveLength(2)
    expect(messages.body.messages[0].role).toBe('user')
    expect(messages.body.messages[1].role).toBe('assistant')

    const runs = await getJson('/api/runs')
    expect(runs.status).toBe(200)
    expect(runs.body.runs).toHaveLength(1)
    expect(runs.body.runs[0].conversationId).toBe('conv-history')
  })

  it('附件上传：合法元数据 201；超过 50MB 上限 400 INVALID_INPUT', async () => {
    const ok = await postJson('/api/chat/attachments', { name: '说明.md', sizeBytes: 1024 })
    expect(ok.status).toBe(201)
    expect(ok.body.attachment).toMatchObject({ name: '说明.md', ext: 'md', storage: 'memory-fixture' })

    const tooLarge = await postJson('/api/chat/attachments', {
      name: '大文件.pdf',
      sizeBytes: 50 * 1024 * 1024 + 1
    })
    expect(tooLarge.status).toBe(400)
    expect(tooLarge.body.code).toBe('INVALID_INPUT')
  })
})
