// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import EvalTasks from './EvalTasks.vue'
import { pageMeta } from './eval-pages'

const api = vi.hoisted(() => ({
  fetchEvalTask: vi.fn(),
  cancelEvalTask: vi.fn(),
  resumeEvalTask: vi.fn(),
  refreshTasks: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/api/eval', () => ({
  fetchEvalTask: api.fetchEvalTask,
  cancelEvalTask: api.cancelEvalTask,
  resumeEvalTask: api.resumeEvalTask
}))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: api.push }) }))
vi.mock('@/components/ui/dialog', () => ({
  Dialog: { props: ['open'], template: '<div v-if="open"><slot /></div>' },
  DialogContent: { template: '<div><slot /></div>' }
}))
vi.mock('./eval-store', () => ({ refreshTasks: api.refreshTasks }))

const running = {
  id: 'E-1042',
  status: 'running' as const,
  progress: 40,
  configLabel: 'v3',
  indexLabel: 'v7',
  datasetLabel: 'v4',
  passRate: null,
  p95Seconds: null,
  costCny: 0.27,
  startedAt: '2026-11-19T16:02:00+08:00',
  stage: '生成'
}

const finished = {
  ...running,
  id: 'E-1041',
  status: 'ok' as const,
  progress: 100,
  p95Seconds: 6.9,
  costCny: 0.42
}

const runningDetail = {
  run: running,
  stages: [
    { name: '查询分析', doneCount: 17, totalCount: 42, ms: 120_000 },
    { name: '候选召回', doneCount: 17, totalCount: 42, ms: 73_000 }
  ],
  bottleneck: '查询分析占 62% 耗时（120000ms / 193000ms），为当前瓶颈。',
  bindings: { config: 'v3', index: 'v7', dataset: 'v4', preset: '—' },
  cost: { generation: 0.19, judge: 0.05, retrieval: 0.03, total: 0.27 }
}

const finishedDetail = {
  run: finished,
  stages: [
    { name: '查询分析', doneCount: 30, totalCount: 30, ms: 110 },
    { name: '生成', doneCount: 30, totalCount: 30, ms: 4520 }
  ],
  bottleneck: '生成占 97% 耗时（4520ms / 4630ms），为当前瓶颈。',
  bindings: { config: 'v3', index: 'v7', dataset: 'v4', preset: '—' },
  cost: { generation: 0.3, judge: 0.08, retrieval: 0.04, total: 0.42 }
}

function mountPanel(props: { tasks: Array<typeof running | typeof finished>; focusTaskId?: string }) {
  return mount(EvalTasks, {
    props: { meta: pageMeta('tasks'), ...props },
    global: {
      config: {
        errorHandler: (error) => {
          throw error
        }
      }
    }
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  api.fetchEvalTask.mockImplementation(async (id: string) =>
    id === 'E-1041' ? finishedDetail : runningDetail
  )
  api.refreshTasks.mockResolvedValue(undefined)
})

describe('EVAL-TASKS-001 执行器与详情', () => {
  it('执行器题数与已用时长取自阶段真实值，不由 progress 或 p95 反推', async () => {
    const wrapper = mountPanel({ tasks: [running] })
    await flushPromises()

    expect(api.fetchEvalTask).toHaveBeenCalledWith('E-1042')
    expect(wrapper.text()).toContain('17 / 42 题')
    expect(wrapper.text()).toContain('已用 3m 13s')
  })

  it('从概览带 focusTaskId 进入时打开指定 run，而不是第一个运行中任务', async () => {
    const wrapper = mountPanel({ tasks: [running], focusTaskId: 'E-1041' })
    await flushPromises()

    expect(wrapper.text()).toContain('E-1041')
    expect(wrapper.text()).toContain('阶段耗时')
    expect(wrapper.findAll('button').some((button) => button.text().includes('E-1041'))).toBe(false)
  })

  it('focusTaskId 变化时更新详情', async () => {
    const wrapper = mountPanel({ tasks: [running] })
    await flushPromises()
    await wrapper.setProps({ focusTaskId: 'E-1041' })
    await flushPromises()

    expect(wrapper.text()).toContain('E-1041')
  })

  it('打开已完成 run 时选中该 run，并可从详情跳到这次报告', async () => {
    const wrapper = mountPanel({ tasks: [finished] })
    await flushPromises()
    await wrapper.findAll('tbody tr')[0].trigger('click')
    await flushPromises()

    expect(wrapper.emitted('selectRun')?.[0]).toEqual(['E-1041'])
    const reportButton = wrapper.findAll('button').find((button) => button.text().includes('查看报告'))
    expect(reportButton).toBeDefined()
    await reportButton!.trigger('click')
    expect(wrapper.emitted('openReport')?.[0]).toEqual(['E-1041'])
  })

  it('无阶段数据时执行器显示 —，不显示 0 / 0 题', async () => {
    api.fetchEvalTask.mockResolvedValue({ ...runningDetail, stages: [] })
    const wrapper = mountPanel({ tasks: [running] })
    await flushPromises()

    expect(wrapper.text()).toMatch(/生成\s*—/)
    expect(wrapper.text()).not.toContain('0 / 0 题')
  })

  it('运行中详情按阶段已完成题数展示，不出现剩余分钟估算', async () => {
    const wrapper = mountPanel({ tasks: [running] })
    await flushPromises()
    await wrapper.findAll('tr')[1].trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('阶段耗时')
    expect(wrapper.text()).toContain('17 / 42 题')
    expect(wrapper.text()).not.toContain('剩余约')
  })

  it('任务列表刷新后重新拉取执行器阶段数据', async () => {
    const wrapper = mountPanel({ tasks: [running] })
    await flushPromises()
    api.fetchEvalTask.mockClear()
    api.fetchEvalTask.mockResolvedValue({
      ...runningDetail,
      run: { ...running, id: 'E-1043' },
      stages: [{ name: '查询分析', doneCount: 5, totalCount: 42, ms: 60_000 }]
    })
    await wrapper.setProps({ tasks: [{ ...running, id: 'E-1043' }] })
    await flushPromises()

    expect(api.fetchEvalTask).toHaveBeenCalledWith('E-1043')
    expect(wrapper.text()).toContain('5 / 42 题')
  })
})
