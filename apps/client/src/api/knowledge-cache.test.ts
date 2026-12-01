// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cachedKnowledgeRead,
  clearKnowledgeCache,
  invalidateKnowledgeCache,
  invalidateKnowledgeReadCache,
  readKnowledgeSnapshot,
  writeKnowledgeSnapshot,
  knowledgeCacheKey
} from './knowledge-cache'

afterEach(() => {
  clearKnowledgeCache()
  vi.useRealTimers()
})

describe('KNOWLEDGE-CACHE 读缓存', () => {
  it('TTL 内命中缓存，不重复回源', async () => {
    const loader = vi.fn(async () => 'v1')
    expect(await cachedKnowledgeRead('k', loader)).toBe('v1')
    expect(await cachedKnowledgeRead('k', loader)).toBe('v1')
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it('同一 key 的并发请求只回源一次（单飞）', async () => {
    let resolve: (value: string) => void = () => {}
    const loader = vi.fn(
      () => new Promise<string>((done) => {
        resolve = done
      })
    )
    const first = cachedKnowledgeRead('k', loader)
    const second = cachedKnowledgeRead('k', loader)
    resolve('v1')
    expect(await Promise.all([first, second])).toEqual(['v1', 'v1'])
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it('超过 TTL 后重新回源', async () => {
    vi.useFakeTimers()
    let version = 'v1'
    const loader = vi.fn(async () => version)
    expect(await cachedKnowledgeRead('k', loader, 1000)).toBe('v1')
    version = 'v2'
    vi.advanceTimersByTime(1500)
    expect(await cachedKnowledgeRead('k', loader, 1000)).toBe('v2')
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('写操作按前缀失效：只清对应知识库的缓存', async () => {
    const loaderA = vi.fn(async () => 'a')
    const loaderB = vi.fn(async () => 'b')
    await cachedKnowledgeRead(knowledgeCacheKey('kb', 'kb-1', 'stats'), loaderA)
    await cachedKnowledgeRead(knowledgeCacheKey('kb', 'kb-2', 'stats'), loaderB)

    invalidateKnowledgeCache(knowledgeCacheKey('kb', 'kb-1'))

    await cachedKnowledgeRead(knowledgeCacheKey('kb', 'kb-1', 'stats'), loaderA)
    await cachedKnowledgeRead(knowledgeCacheKey('kb', 'kb-2', 'stats'), loaderB)
    expect(loaderA).toHaveBeenCalledTimes(2)
    expect(loaderB).toHaveBeenCalledTimes(1)
  })

  it('读取返回前发生失效时，旧结果不得回填缓存', async () => {
    let resolve: (value: string) => void = () => {}
    const slow = cachedKnowledgeRead(
      knowledgeCacheKey('kb', 'kb-1', 'stats'),
      () => new Promise<string>((done) => {
        resolve = done
      })
    )

    invalidateKnowledgeCache(knowledgeCacheKey('kb', 'kb-1'))
    resolve('old')
    await slow

    const loader = vi.fn(async () => 'new')
    expect(await cachedKnowledgeRead(knowledgeCacheKey('kb', 'kb-1', 'stats'), loader)).toBe('new')
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it('失效后新读者不加入已在途的旧请求', async () => {
    let resolveOld: (value: string) => void = () => {}
    const oldRead = cachedKnowledgeRead(
      knowledgeCacheKey('kb', 'kb-1', 'detail'),
      () => new Promise<string>((done) => {
        resolveOld = done
      })
    )
    invalidateKnowledgeCache(knowledgeCacheKey('kb', 'kb-1'))

    const loader = vi.fn(async () => 'fresh')
    expect(await cachedKnowledgeRead(knowledgeCacheKey('kb', 'kb-1', 'detail'), loader)).toBe('fresh')
    expect(loader).toHaveBeenCalledTimes(1)

    resolveOld('stale')
    expect(await oldRead).toBe('stale')
  })

  it('失败结果不落缓存，下次仍然回源', async () => {
    const loader = vi.fn(async () => null)
    expect(await cachedKnowledgeRead('k', loader)).toBeNull()
    expect(await cachedKnowledgeRead('k', loader)).toBeNull()
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('ok:false 的失败回包不落缓存，重试按钮才能真正回源', async () => {
    const loader = vi.fn(async () => ({ ok: false, documents: [] }))
    await cachedKnowledgeRead('k', loader)
    await cachedKnowledgeRead('k', loader)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('路由快照可同步读取，写操作后立即失效', () => {
    writeKnowledgeSnapshot('ui:kb-list', { list: ['a'] })
    expect(readKnowledgeSnapshot('ui:kb-list')).toEqual({ list: ['a'] })

    invalidateKnowledgeCache(knowledgeCacheKey('kb', 'kb-1'))

    expect(readKnowledgeSnapshot('ui:kb-list')).toBeNull()
  })

  it('重建轮询只清接口缓存，不打掉路由快照', () => {
    writeKnowledgeSnapshot('ui:kb|kb-1', 'snapshot')

    invalidateKnowledgeReadCache(knowledgeCacheKey('kb', 'kb-1'))

    expect(readKnowledgeSnapshot('ui:kb|kb-1')).toBe('snapshot')
  })
})
