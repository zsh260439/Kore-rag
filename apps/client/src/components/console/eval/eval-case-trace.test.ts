// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import EvalCase from './EvalCase.vue'
import TraceConsole from '../trace/TraceConsole.vue'
import { pageMeta } from './eval-pages'

const api = vi.hoisted(() => ({
  fetchEvalCase: vi.fn(),
  fetchRuns: vi.fn(),
  fetchRunDetail: vi.fn(),
  rerunRun: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/api/eval', () => ({ fetchEvalCase: api.fetchEvalCase }))
vi.mock('@/api/runs', () => ({
  fetchRuns: api.fetchRuns,
  fetchRunDetail: api.fetchRunDetail,
  rerunRun: api.rerunRun
}))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: api.push }) }))
vi.mock('@/components/ui/AppIcon.vue', () => ({ default: { template: '<i />' } }))
vi.mock('@/components/ui/button', () => ({
  Button: { template: '<button v-bind="$attrs"><slot /></button>' }
}))
vi.mock('@/components/ui/empty', () => ({
  Empty: { template: '<div><slot /></div>' },
  EmptyHeader: { template: '<div><slot /></div>' },
  EmptyTitle: { template: '<div><slot /></div>' },
  EmptyDescription: { template: '<div><slot /></div>' }
}))

const detail = {
  id: 'SMK-001',
  question: '沉降报警值是多少？',
  kind: 'fact' as const,
  score: null,
  passed: null,
  answer: '报警值为 20 毫米。',
  why: '',
  datasetLabel: 'v1',
  taskId: 'E-1041',
  runId: 'tr-1041-q01',
  answerKind: 'answer' as const,
  spans: [],
  evidence: []
}

beforeEach(() => {
  vi.clearAllMocks()
  api.fetchEvalCase.mockResolvedValue(detail)
  api.fetchRuns.mockResolvedValue({ ok: true, runs: [] })
})

describe('EVAL-CASE-002 Case 到链路追踪的真实跳转', () => {
  it('Case 页点击后 emits 带 runId 的真实详情', async () => {
    const wrapper = mount(EvalCase, {
      props: {
        meta: pageMeta('case'),
        cases: [{ id: detail.id, question: detail.question, kind: detail.kind, score: null, passed: null }]
      }
    })
    await flushPromises()

    const button = wrapper.findAll('button').find((item) => item.text().includes('在链路追踪中查看'))
    expect(button).toBeDefined()
    await button!.trigger('click')

    expect(wrapper.emitted('openTrace')?.[0]?.[0]).toMatchObject({
      id: 'SMK-001',
      taskId: 'E-1041',
      runId: 'tr-1041-q01'
    })
  })

  it('链路追踪挂载后显示评测来源条', async () => {
    const wrapper = mount(TraceConsole, {
      props: { evalContext: detail },
      attachTo: document.body
    })
    await flushPromises()

    const banner = wrapper.find('[data-trace-eval-context]')
    expect(banner.exists()).toBe(true)
    expect(banner.text()).toContain('来自评测 Case')
    expect(banner.text()).toContain('SMK-001')
    expect(banner.text()).toContain('沉降报警值是多少？')
    expect(banner.text()).toContain('— · —')
    expect(banner.text()).not.toContain('pass')
    wrapper.unmount()
  })
})
