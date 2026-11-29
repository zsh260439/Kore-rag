// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import EvalCost from './EvalCost.vue'
import { pageMeta } from './eval-pages'

vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: vi.fn() }) }))

describe('EVAL-COST-001 空用量', () => {
  it('没有成本数据时四项 KPI 显示 —，不显示 0 / ¥0.00', () => {
    const wrapper = mount(EvalCost, {
      props: { meta: pageMeta('cost'), cost: null }
    })
    const text = wrapper.text()
    expect(text).toMatch(/本月支出\s*—/)
    expect(text).toMatch(/评测 run\s*—/)
    expect(text).toMatch(/单题均价\s*—/)
    expect(text).toMatch(/较上月\s*—/)
    expect(text).not.toContain('NaN')
  })

  it('空 days/runs 时显示诚实空态', () => {
    const wrapper = mount(EvalCost, {
      props: {
        meta: pageMeta('cost'),
        cost: {
          monthCostCny: 0,
          runCount: null,
          costPerQuestionCny: null,
          monthOverMonthCny: null,
          forecastCny: null,
          days: [],
          runs: [],
          breakdown: []
        }
      }
    })
    expect(wrapper.text()).toContain(pageMeta('cost').emptyTitle)
    expect(wrapper.text()).toContain('—')
  })
})
