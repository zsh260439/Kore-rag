import { describe, expect, it } from 'vitest'
import { RetrievalService, RetrievalScopeError } from '../src/modules/retrieval/retrieval.service.js'
import { HARD_LIMITS } from '../src/modules/retrieval/retrieval.constants.js'
import { CORPUS } from './fixtures/corpus.js'
import { createPort } from './fixtures/retrieval-port.js'
import { createClock } from './fixtures/clock.js'

function createService() {
  const port = createPort(CORPUS)
  const clock = createClock()
  return { service: new RetrievalService(port, { nowMs: () => clock.nowMs() }), port }
}

const scope = { kbIds: ['kb-1'], indexVersions: ['idx-7'] }

describe('HITTEST-001 命中测试复用线上检索管线', () => {
  it('返回双通道候选，并保留每条命中的通道来源与四路分数', async () => {
    const { service } = createService()
    const result = await service.hitTest({ query: '冷链药品运输温度要求', ...scope })

    expect(result.candidates.length).toBeGreaterThan(0)
    expect(result.candidateCount).toBeGreaterThanOrEqual(result.recalled)
    // 同一 chunk 被两路同时召回时，matchedBy 必须两个通道都在，UI 才能解释排序
    const bothChannels = result.candidates.find(
      (candidate) => candidate.matchedBy.includes('bm25') && candidate.matchedBy.includes('vector')
    )
    expect(bothChannels).toBeDefined()
    expect(bothChannels?.rrfScore).toBeGreaterThan(0)
    expect(bothChannels?.bm25Score).not.toBeNull()
    expect(bothChannels?.vectorScore).not.toBeNull()
    // 命中测试不带证据需求，展示分要回填成 CE/RRF，不能全是 0
    expect(result.candidates.every((candidate) => candidate.evidenceScore > 0)).toBe(true)
  })

  it('漏斗守恒：candidateCount - duplicate = recalled', async () => {
    const { service } = createService()
    const result = await service.hitTest({ query: '冷链药品运输温度要求', ...scope })
    expect(result.candidateCount - result.drops.duplicate).toBe(result.recalled)
    expect(result.kept + result.drops.low_score + result.drops.budget).toBe(result.recalled)
  })

  it('未绑定 indexVersion 时拒绝，而不是静默查全库', async () => {
    const { service } = createService()
    await expect(
      service.hitTest({ query: '冷链', kbIds: ['kb-1'], indexVersions: [] })
    ).rejects.toBeInstanceOf(RetrievalScopeError)
  })

  it('寒暄查询不会被 direct 路由短路：命中测试是显式检索', async () => {
    const { service } = createService()
    const result = await service.hitTest({ query: '你好', ...scope })
    expect(result.query).toBe('你好')
    expect(Array.isArray(result.candidates)).toBe(true)
  })

  it('topK 超过硬上限时按上限取候选，不在 SQL 里放大', async () => {
    const { service, port } = createService()
    await service.hitTest({ query: '冷链', ...scope, topK: 99 })
    expect(port.calls.length).toBeGreaterThan(0)
    expect(port.calls[0].query.limit).toBeLessThanOrEqual(HARD_LIMITS.maxCandidateLimit)
  })
})
