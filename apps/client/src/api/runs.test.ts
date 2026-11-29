import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchRunDetail, fetchRuns, rerunRun } from './runs'

afterEach(() => vi.unstubAllGlobals())

const run = {
  runId: 'run-1',
  conversationId: 'conv-1',
  mode: 'dots',
  think: false,
  processKind: 'template',
  status: 'completed',
  query: '温度要求',
  narrativeVersion: 1,
  startedAt: 't1',
  model: 'deepseek',
}

describe('RUN-API-001 run 列表', () => {
  it('解析真实 run 摘要', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, runs: [run] }),
    })))

    const result = await fetchRuns()

    expect(result.ok).toBe(true)
    expect(result.runs).toEqual([run])
  })

  it('ok 不为 true 时回退为空', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: false, runs: [] }),
    })))

    const result = await fetchRuns()

    expect(result).toEqual({ ok: false, runs: [] })
  })
})

describe('RUN-API-002 run 详情', () => {
  it('解析状态与 payload', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, status: 'completed', payload: { trace: { runId: 'run-1' } } }),
    })))

    const result = await fetchRunDetail('run-1')

    expect(result.ok).toBe(true)
    expect(result.status).toBe('completed')
    expect(result.payload).toEqual({ trace: { runId: 'run-1' } })
  })

  it('非 2xx 时全 null 回退', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ ok: false }),
    })))

    const result = await fetchRunDetail('run-1')

    expect(result).toEqual({ ok: false, status: null, payload: null })
  })
})

describe('RUN-API-003 重跑', () => {
  it('沿用原会话与问题发送，并返回新 runId', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, snapshot: { runId: 'run-next' } }),
    }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await rerunRun({
      conversationId: 'conv-1',
      mode: 'rag',
      think: true,
      query: '温度要求是多少',
    })

    expect(result).toEqual({ ok: true, runId: 'run-next', message: null })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/api/conversations/conv-1/messages')
    const body = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(body).toMatchObject({ query: '温度要求是多少', mode: 'rag', think: true, web: false, rewrite: false })
    expect(typeof body.clientMessageId).toBe('string')
  })

  it('受理失败时透传服务端 message，不伪造 runId', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      json: async () => ({ ok: false, message: '队列繁忙' }),
    })))

    const result = await rerunRun({
      conversationId: 'conv-1',
      mode: 'rag',
      think: false,
      query: 'q',
    })

    expect(result).toEqual({ ok: false, runId: null, message: '队列繁忙' })
  })

  it('202 排队快照的 runId 在顶层，也要能取到', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 202,
      json: async () => ({ ok: true, queueId: 'q1', runId: 'run-queued', status: 'wait', position: 1 }),
    })))

    const result = await rerunRun({ conversationId: 'conv-1', mode: 'rag', think: false, query: 'q' })

    expect(result).toEqual({ ok: true, runId: 'run-queued', message: null })
  })

  it('响应非 2xx 但带 runId 时不得当作成功', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 409,
      json: async () => ({ ok: false, snapshot: { runId: 'run-dup' } }),
    })))

    const result = await rerunRun({ conversationId: 'conv-1', mode: 'rag', think: false, query: 'q' })

    expect(result.ok).toBe(false)
  })
})
