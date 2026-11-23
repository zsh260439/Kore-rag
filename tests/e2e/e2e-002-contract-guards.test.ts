/**
 * E2E-002 契约守卫与诚实阻塞：校验错误码、冻结边界、索引阻塞口径。
 *
 * 口径：02 §9 错误码表、BACKEND-INTEGRATION.md §5/§6/§8。
 * 索引 / KB / 文档管理链路阻塞：不提供返回“索引成功”的占位端点；
 * 本用例以「伪索引端点不存在（404 NOT_FOUND）」表达 documented 阻塞，不伪造索引成功。
 * 守卫跳过与断言失败区分：本文件全部走进程内存 fixture，无 DB 依赖，不使用条件跳过。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getJson, postJson, startE2eServer, type E2eServer } from './helpers/bootstrap.js'

describe('E2E-002 契约守卫与冻结边界', () => {
  let server: E2eServer

  beforeAll(async () => {
    server = await startE2eServer()
  })

  afterAll(async () => {
    await server.close()
  })

  it('附件校验：空名 / 负大小 / 非有限数 / 超 50MB 均 400 INVALID_INPUT', async () => {
    const cases = [
      { name: '   ', sizeBytes: 1024, reason: '空名' },
      { name: 'x.pdf', sizeBytes: -1, reason: '负数' },
      { name: 'x.pdf', sizeBytes: Number.NaN, reason: 'NaN' },
      { name: 'x.pdf', sizeBytes: 50 * 1024 * 1024 + 1, reason: '超 50MB' }
    ]
    for (const body of cases) {
      const res = await postJson(server.baseUrl, '/api/chat/attachments', body)
      expect(res.status, body.reason).toBe(400)
      expect(res.body.code, body.reason).toBe('INVALID_INPUT')
    }
  })

  it('agentic + think=false：400 INVALID_RUN_OPTIONS，且不登记 run', async () => {
    const res = await postJson(server.baseUrl, '/api/conversations/e2e-002-bad/messages', {
      clientMessageId: 'e2e-002-bad-1',
      query: '非法组合校验',
      mode: 'agentic',
      think: false
    })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_RUN_OPTIONS')

    const runs = await getJson(server.baseUrl, '/api/runs')
    expect(runs.body.runs.some((run: any) => run.query === '非法组合校验')).toBe(false)
  })

  it('未知会话历史 404 NOT_FOUND；未知 run 的流 / 取消 / 查询均 404 RUN_NOT_FOUND', async () => {
    const messages = await getJson(server.baseUrl, '/api/conversations/no-such-conv/messages')
    expect(messages.status).toBe(404)
    expect(messages.body.code).toBe('NOT_FOUND')

    const stream = await postJson(server.baseUrl, '/api/chat/stream', { runId: 'run-no-such' })
    expect(stream.status).toBe(404)
    expect(stream.body.code).toBe('RUN_NOT_FOUND')

    const cancel = await postJson(server.baseUrl, '/api/runs/run-no-such/cancel', {})
    expect(cancel.status).toBe(404)
    expect(cancel.body.code).toBe('RUN_NOT_FOUND')

    const getRun = await getJson(server.baseUrl, '/api/runs/run-no-such')
    expect(getRun.status).toBe(404)
    expect(getRun.body.code).toBe('RUN_NOT_FOUND')
  })

  it('索引 / KB / 文档管理链路阻塞：伪索引端点一律 404，不冒充索引成功', async () => {
    const blocked: Array<{ method: 'GET' | 'POST'; path: string; body?: unknown }> = [
      { method: 'GET', path: '/api/knowledge-bases' },
      { method: 'POST', path: '/api/knowledge-bases', body: { name: '伪知识库' } },
      { method: 'GET', path: '/api/knowledge-bases/kb-1/documents' },
      { method: 'POST', path: '/api/knowledge-bases/kb-1/index-versions', body: { label: 'v99' } },
      { method: 'POST', path: '/api/documents/d1/rebuild', body: {} },
      { method: 'GET', path: '/api/chat/attachments/att-1' },
      { method: 'DELETE', path: '/api/chat/attachments/att-1' }
    ]
    for (const route of blocked) {
      const res = await fetch(`${server.baseUrl}${route.path}`, {
        method: route.method,
        headers: { 'Content-Type': 'application/json' },
        body: route.body ? JSON.stringify(route.body) : undefined
      })
      expect(res.status, route.path).toBe(404)
      const body = await res.json()
      expect(body.code, route.path).toBe('NOT_FOUND')
    }
  })

  it('冻结边界：web 字段保留但无 Web 通道接线；RAG 检索通道仅 knowledge，attempts=1', async () => {
    const sent = await postJson(server.baseUrl, '/api/conversations/e2e-002-freeze/messages', {
      clientMessageId: 'e2e-002-freeze-1',
      query: '冷链药品运输温度要求',
      mode: 'rag',
      think: false,
      web: true,
      rewrite: false,
      kbIds: ['kb-1']
    })
    expect(sent.status).toBe(201)
    expect(sent.body.snapshot.web).toBe(true)

    const runId = sent.body.snapshot.runId
    await new Promise((resolve) => setTimeout(resolve, 300))
    const run = await getJson(server.baseUrl, `/api/runs/${runId}`)
    const payload = run.body.payload
    expect(payload.agentic).toBeNull()
    expect(payload.retrieval.attempts).toHaveLength(1)
    expect(payload.retrieval.attempts[0].channel).toBe('knowledge')
  })

  it('非法 JSON 请求体 400 INVALID_INPUT；未知路由 404 NOT_FOUND', async () => {
    const res = await fetch(`${server.baseUrl}/api/conversations/e2e-002-json/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{不是合法 JSON'
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.code).toBe('INVALID_INPUT')

    const unknown = await getJson(server.baseUrl, '/api/unknown-route')
    expect(unknown.status).toBe(404)
    expect(unknown.body.code).toBe('NOT_FOUND')
  })
})
