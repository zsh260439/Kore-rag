// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import EvalDash from './EvalDash.vue'
import { pageMeta } from './eval-pages'

vi.mock('@/api/eval', () => ({ fetchEvalMetricVersion: vi.fn() }))
vi.mock('@/components/ui/dialog', () => ({
  Dialog: { props: ['open'], template: '<div v-if="open"><slot /></div>' },
  DialogContent: { template: '<div><slot /></div>' }
}))

describe('EVAL-DASH-001 概览空值', () => {
  it('概览未加载时本月支出显示 —，不显示 ¥0.0', () => {
    const text = mount(EvalDash, {
      props: { meta: pageMeta('dash'), overview: null, versions: [] }
    }).text()
    expect(text).toMatch(/本月\s*—/)
    expect(text).not.toContain('¥0.0')
  })

  it('版本详情成本取后端 costCny，权重取服务端 layers', async () => {
    const { fetchEvalMetricVersion } = await import('@/api/eval')
    vi.mocked(fetchEvalMetricVersion).mockResolvedValue({
      id: 'v12',
      sha: 'abc',
      kind: 'smoke',
      caseCount: 30,
      tokensLabel: '1.2M',
      costCny: 1.37,
      durationMs: 193000,
      metrics: {
        recallK: 92, ctxRecall: 88, mrr: 0.8, ctxPrec: 90, ndcg: 0.82,
        faith: 94, ansRel: 91, halluc: 4, p95: 6.9, costPerQ: 0.014, fallback: 2
      },
      vpass: 88,
      layers: [
        { label: '召回', weight: 28, score: 90 },
        { label: '检索', weight: 28, score: 88 },
        { label: '生成', weight: 28, score: 92 },
        { label: '其他', weight: 16, score: 80 }
      ],
      createdAt: '2026-11-19T14:38:00+08:00',
      opt: '',
      files: '',
      deltas: {
        recallK: null, ctxRecall: null, mrr: null, ctxPrec: null, ndcg: null,
        faith: null, ansRel: null, halluc: null, p95: null, costPerQ: null, fallback: null
      }
    })
    const wrapper = mount(EvalDash, {
      props: {
        meta: pageMeta('dash'),
        overview: {
          vpass: 88,
          currentVersion: 'v12',
          layers: [],
          recentRuns: [],
          monthCostCny: 128.4,
          costBreakdown: [],
          currentScope: { caseCount: 30, tokensLabel: '1.2M', costCny: 1.37, durationMs: 193000 }
        },
        versions: [
          {
            id: 'v12', sha: 'abc', kind: 'smoke', caseCount: 30, tokensLabel: '1.2M',
            costCny: 1.37, durationMs: 193000,
            metrics: {
              recallK: 92, ctxRecall: 88, mrr: 0.8, ctxPrec: 90, ndcg: 0.82,
              faith: 94, ansRel: 91, halluc: 4, p95: 6.9, costPerQ: 0.014, fallback: 2
            },
            vpass: 88,
            layers: [],
            createdAt: '2026-11-19T14:38:00+08:00'
          }
        ]
      }
    })
    await wrapper.find('button[aria-label^="版本 v12"]').trigger('click')
    await flushPromises()

    const text = wrapper.text()
    expect(text).toContain('耗时 3m13s · 成本 ¥1.37')
    expect(text).toMatch(/召回层\s*28%/)
    expect(text).not.toContain('¥0.9/M tok')
  })
})
