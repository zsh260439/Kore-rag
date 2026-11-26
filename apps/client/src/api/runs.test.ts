import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchRunDetail, fetchRuns } from './runs'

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
