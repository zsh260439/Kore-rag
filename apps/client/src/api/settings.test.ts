import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_RUNTIME_SETTINGS } from '@kore/share-type'
import { fetchSettings, saveSettings } from './settings'

function stubFetch(handler: (url: string, init?: RequestInit) => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(handler))
}

afterEach(() => vi.unstubAllGlobals())

const state = {
  scope: 'global',
  values: DEFAULT_RUNTIME_SETTINGS,
  global: DEFAULT_RUNTIME_SETTINGS,
  override: null,
  version: 1,
  updatedAt: '2026-11-29T08:00:00.000Z',
}

describe('SETTINGS-API-001 读取', () => {
  it('全局读取解析 state，不带 kbId 查询参数', async () => {
    stubFetch(async (url) => {
      expect(url).toContain('/api/settings')
      expect(url).not.toContain('kbId=')
      return new Response(JSON.stringify({ ok: true, ...state }), { status: 200 })
    })

    const result = await fetchSettings(null)

    expect(result).toEqual({ ok: true, ...state })
  })

  it('单库读取带 kbId，并对 kbId 做编码', async () => {
    stubFetch(async (url) => {
      expect(url).toContain(`kbId=${encodeURIComponent('kb/1')}`)
      return new Response(JSON.stringify({ ok: true, ...state, scope: 'kb' }), { status: 200 })
    })

    const result = await fetchSettings('kb/1')

    expect(result?.scope).toBe('kb')
  })

  it('端点不可达或非 ok 时返回 null，由页面渲染诚实失败态', async () => {
    stubFetch(async () => new Response(JSON.stringify({ ok: false }), { status: 500 }))
    expect(await fetchSettings(null)).toBeNull()

    stubFetch(async () => {
      throw new Error('offline')
    })
    expect(await fetchSettings(null)).toBeNull()
  })
})

describe('SETTINGS-API-002 发布', () => {
  it('PUT 提交 values，成功返回新 state', async () => {
    stubFetch(async (url, init) => {
      expect(url).toContain('/api/settings')
      expect(init?.method).toBe('PUT')
      expect(JSON.parse(String(init?.body))).toEqual({
        values: { ...DEFAULT_RUNTIME_SETTINGS, 'retrieval.workspaceTopK': 8 },
      })
      return new Response(JSON.stringify({ ok: true, ...state, version: 2 }), { status: 201 })
    })

    const result = await saveSettings(
      null,
      { ...DEFAULT_RUNTIME_SETTINGS, 'retrieval.workspaceTopK': 8 },
    )

    expect(result.ok).toBe(true)
  })

  it('服务端 400 保留真实 code 与 message，供页面原样提示', async () => {
    stubFetch(
      async () =>
        new Response(
          JSON.stringify({
            ok: false,
            status: 400,
            code: 'INVALID_INPUT',
            message: 'retrieval.workspaceTopK 不能大于 12',
          }),
          { status: 400 },
        ),
    )

    const result = await saveSettings(null, DEFAULT_RUNTIME_SETTINGS)

    expect(result).toEqual({
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'retrieval.workspaceTopK 不能大于 12',
    })
  })

  it('网络异常返回 NETWORK_ERROR，不伪造保存成功', async () => {
    stubFetch(async () => {
      throw new Error('offline')
    })

    const result = await saveSettings(null, DEFAULT_RUNTIME_SETTINGS)

    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(result.code).toBe('NETWORK_ERROR')
  })

  it('非 JSON 响应返回 PROVIDER_ERROR 并保留状态码，不抛异常', async () => {
    stubFetch(async () => new Response('<html>502 Bad Gateway</html>', { status: 502 }))

    const result = await saveSettings(null, DEFAULT_RUNTIME_SETTINGS)

    expect(result).toEqual({
      ok: false,
      status: 502,
      code: 'PROVIDER_ERROR',
      message: '服务端响应不是合法 JSON',
    })
  })
})
