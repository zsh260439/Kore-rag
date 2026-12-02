import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchEvalOverview,
  fetchEvalTasks,
  fetchEvalConfig,
  fetchEvalReport,
  fetchEvalCases,
  fetchEvalCase,
  fetchEvalPrices,
  createEvalTask,
  saveEvalConfig,
  setEvalIndexCurrent
} from './eval'

const okJson = (body: object) =>
  Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true, ...body }) } as Response)

type FetchCall = [string, RequestInit?]

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('EVAL-CLIENT-API-001 只读取数', () => {
  it('overview 解析 vpass 与成本分类', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        okJson({
          vpass: 92.3,
          currentVersion: 'v12',
          layers: [{ label: '召回', weight: 28, score: 90 }],
          recentRuns: [],
          monthCostCny: 128.4,
          costBreakdown: [{ operation: 'generation', label: '生成', costCny: 94.8, share: 0.74 }],
          currentScope: { caseCount: 120, tokensLabel: '1.24M', costCny: 1.86, durationMs: 440000 }
        })
      )
    )
    const overview = await fetchEvalOverview()
    expect(overview?.vpass).toBe(92.3)
    expect(overview?.costBreakdown[0].label).toBe('生成')
  })

  it('tasks 透传 status 查询参数', async () => {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => okJson({ tasks: [] }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchEvalTasks('err')
    expect(String((fetchMock.mock.calls[0] as FetchCall)[0])).toContain('/api/eval/tasks?status=err')
  })

  it('cases 透传 taskId，保证报告与 Case 跟随同一个 run', async () => {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => okJson({ cases: [] }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchEvalCases({ taskId: 'E-1041' })
    expect(String((fetchMock.mock.calls[0] as FetchCall)[0])).toContain('/api/eval/cases?taskId=E-1041')
  })

  it('case 详情透传 taskId，避免取到别的 run 的得分', async () => {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => okJson({ id: 'Q01' }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchEvalCase('Q01', 'E-1041')
    expect(String((fetchMock.mock.calls[0] as FetchCall)[0])).toContain(
      '/api/eval/cases/Q01?taskId=E-1041'
    )
  })

  it('端点不可达时返回 null，不抛异常', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
    await expect(fetchEvalConfig()).resolves.toBeNull()
    await expect(fetchEvalReport()).resolves.toBeNull()
    await expect(fetchEvalCases()).resolves.toBeNull()
    await expect(fetchEvalPrices()).resolves.toBeNull()
  })
})

describe('EVAL-CLIENT-API-002 写操作', () => {
  it('createEvalTask 提交三个版本标签', async () => {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => okJson({ id: 'E-1043' }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await createEvalTask({ configLabel: 'v3', indexLabel: 'v7', datasetLabel: 'v4' })
    expect(result.ok).toBe(true)
    const init = (fetchMock.mock.calls[0] as FetchCall)[1] as RequestInit
    expect(JSON.parse(String(init.body))).toEqual({
      configLabel: 'v3',
      indexLabel: 'v7',
      datasetLabel: 'v4'
    })
  })

  it('saveEvalConfig 走 PUT /config/draft', async () => {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => okJson({ label: 'v4' }))
    vi.stubGlobal('fetch', fetchMock)
    await saveEvalConfig({ topK: 8 })
    const [url, init] = fetchMock.mock.calls[0] as FetchCall
    expect(url).toContain('/api/eval/config/draft')
    expect(init?.method).toBe('PUT')
  })

  it('setEvalIndexCurrent 走 activate 子路径', async () => {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => okJson({ label: 'v6' }))
    vi.stubGlobal('fetch', fetchMock)
    await setEvalIndexCurrent('abc')
    expect(String((fetchMock.mock.calls[0] as FetchCall)[0])).toContain('/api/eval/index-versions/abc/activate')
  })

  it('服务端错误保留真实 code/message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 404,
          json: () => Promise.resolve({ ok: false, code: 'NOT_FOUND', message: '版本不存在' })
        } as Response)
      )
    )
    const result = await saveEvalConfig({ topK: 8 })
    expect(result).toEqual({ ok: false, status: 404, code: 'NOT_FOUND', message: '版本不存在' })
  })
})
