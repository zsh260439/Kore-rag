// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import EvalConsole from './EvalConsole.vue'

const api = vi.hoisted(() => ({
  createEvalTask: vi.fn(),
  fetchEvalCases: vi.fn(),
  loadEvalState: vi.fn(),
  refreshReport: vi.fn(),
  refreshTasks: vi.fn(),
  push: vi.fn(),
  saveConfig: vi.fn(),
  openImport: vi.fn(),
  selectCase: vi.fn(),
}))

const state = reactive({
  loading: false,
  loaded: true,
  overview: {
    vpass: 88,
    currentVersion: 'v12',
    layers: [],
    recentRuns: [],
    monthCostCny: 1.79,
    costBreakdown: [],
    currentScope: { caseCount: 30, tokensLabel: '1.2M', costCny: 0.42, durationMs: 193000 }
  },
  versions: [],
  activities: [],
  todos: [],
  tasks: [
    {
      id: 'E-1041',
      status: 'ok',
      progress: 100,
      configLabel: 'v3',
      indexLabel: 'v7',
      datasetLabel: 'v4',
      passRate: 96.7,
      p95Seconds: 6.9,
      costCny: 0.42,
      startedAt: '2026-11-19T14:38:00+08:00',
      stage: ''
    }
  ],
  report: null,
  config: {
    current: {
      id: 'cfg-3',
      label: 'v3',
      note: '',
      params: {},
      createdAt: '2026-11-19T16:02:00+08:00',
      createdBy: 'api',
      current: true
    },
    params: {},
    versions: [],
    presets: []
  },
  indexVersions: [
    {
      id: 'idx-7',
      label: 'v7',
      embedding: 'Qwen3-Embedding-0.6B',
      dimensions: 1024,
      chunkSize: 420,
      overlap: 60,
      splitter: 'section',
      documentCount: 30,
      chunkCount: 1284,
      storageBytes: 1_932_735_283,
      status: 'ok',
      current: true,
      createdAt: '2026-11-19T15:58:00+08:00'
    }
  ],
  prompts: [],
  datasets: [
    {
      id: 'ds-4',
      label: 'v4',
      name: '回归 30 题',
      caseCount: 30,
      factCount: 18,
      multiCount: 7,
      refusalCount: 5,
      source: 'seed',
      goldFactCount: 30,
      judgeMethod: 'judge',
      current: true,
      createdAt: '2026-11-19T14:06:00+08:00'
    }
  ],
  docs: null,
  cost: {
    monthCostCny: 1.79,
    runCount: 6,
    costPerQuestionCny: 0.0597,
    monthOverMonthCny: null,
    forecastCny: null,
    days: [],
    runs: [],
    breakdown: []
  },
  prices: []
})

vi.mock('@/api/eval', () => ({
  createEvalTask: api.createEvalTask,
  fetchEvalCases: api.fetchEvalCases
}))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: api.push }) }))
vi.mock('@/components/ui/dialog', () => ({
  Dialog: { props: ['open'], template: '<div v-if="open"><slot /></div>' },
  DialogContent: { template: '<div><slot /></div>' }
}))
vi.mock('./eval-store', () => ({
  get evalState() {
    return state
  },
  loadEvalState: api.loadEvalState,
  refreshReport: api.refreshReport,
  refreshTasks: api.refreshTasks,
  refreshConfig: vi.fn(),
  refreshIndexVersions: vi.fn(),
  refreshPrompts: vi.fn(),
  refreshDatasets: vi.fn(),
  refreshPrices: vi.fn()
}))

const ConfigStub = defineComponent({
  name: 'EvalConfig',
  setup(_, { expose }) {
    expose({ save: api.saveConfig })
    return () => h('div')
  }
})
const DatasetStub = defineComponent({
  name: 'EvalDataset',
  setup(_, { expose }) {
    expose({ openImport: api.openImport })
    return () => h('div')
  }
})
const TasksStub = defineComponent({
  name: 'EvalTasks',
  props: ['meta', 'tasks', 'focusTaskId'],
  setup(props) {
    return () => h('div', { 'data-focus': props.focusTaskId })
  }
})
const DashStub = defineComponent({
  name: 'EvalDash',
  emits: ['go', 'openTask'],
  setup() {
    return () => h('div')
  }
})
const CaseStub = defineComponent({
  name: 'EvalCase',
  setup(_, { expose }) {
    expose({ select: api.selectCase })
    return () => h('div')
  }
})

function mountConsole() {
  return mount(EvalConsole, {
    global: {
      stubs: {
        EvalConfig: ConfigStub,
        EvalDataset: DatasetStub,
        EvalTasks: TasksStub,
        EvalDash: DashStub,
        EvalCase: CaseStub
      }
    }
  })
}

function buttonByText(wrapper: ReturnType<typeof mountConsole>, text: string) {
  const button = wrapper.findAll('button').find((item) => item.text().trim() === text)
  if (button === undefined) throw new Error(`未找到按钮：${text}`)
  return button
}

beforeEach(() => {
  vi.clearAllMocks()
  api.loadEvalState.mockResolvedValue(undefined)
  api.fetchEvalCases.mockResolvedValue([])
  api.createEvalTask.mockResolvedValue({ ok: true, id: 'E-1043' })
})

describe('EVAL-CONSOLE-001 页头动作与估算', () => {
  it('新建 run 只展示真实历史 p95 与单题均价，不在前端推算总量', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await buttonByText(wrapper, '新建 run').trigger('click')

    const text = wrapper.text()
    expect(text).toContain('历史 p95 均值')
    expect(text).toContain('6.9s')
    expect(text).toContain('本月单题均价')
    expect(text).toContain('¥0.060')
    expect(text).not.toContain('3 分 27 秒')
    expect(text).not.toContain('¥0.56')
    expect(text).not.toContain('6 分 20 秒')
    expect(text).not.toContain('¥0.42（按本月单题均价）')
  })

  it('缺少配置版本时不开空表单，直接引导到配置页', async () => {
    const original = state.config
    state.config = null as never
    try {
      const wrapper = mountConsole()
      await flushPromises()
      await buttonByText(wrapper, '新建 run').trigger('click')
      await flushPromises()

      expect(api.push).toHaveBeenCalledWith('先创建配置版本，再创建 run')
      expect(wrapper.text()).toContain('配置版本')
      expect(wrapper.text()).not.toContain('创建 run')
    } finally {
      state.config = original
    }
  })

  it('保存为版本调用配置页真实保存', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await buttonByText(wrapper, '资产').trigger('click')
    await buttonByText(wrapper, '配置版本').trigger('click')
    await buttonByText(wrapper, '保存为版本').trigger('click')

    expect(api.saveConfig).toHaveBeenCalledTimes(1)
  })

  it('导入用例打开数据集页真实导入弹窗', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await buttonByText(wrapper, '资产').trigger('click')
    await buttonByText(wrapper, '数据集').trigger('click')
    await buttonByText(wrapper, '导入用例').trigger('click')

    expect(api.openImport).toHaveBeenCalledTimes(1)
  })

  it('最近 run 点击把 run id 传给任务页', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    wrapper.findComponent(DashStub).vm.$emit('openTask', 'E-1041')
    await flushPromises()

    expect(wrapper.findComponent(TasksStub).props('focusTaskId')).toBe('E-1041')
  })

  it('顶部 run 选择器绑定最近 run，并让 Case 跟随同一个 taskId', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const select = wrapper.find<HTMLSelectElement>('select[aria-label="当前评测 run"]')
    expect(select.exists()).toBe(true)
    expect(select.element.value).toBe('E-1041')
    expect(api.fetchEvalCases).toHaveBeenCalledWith({ taskId: 'E-1041' })
  })

  it('从链路返回 Case 时等组件挂载后再选中', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await (wrapper.vm as unknown as { openCase: (id: string) => Promise<void> }).openCase('SMK-001')

    expect(api.selectCase).toHaveBeenCalledWith('SMK-001')
  })

  it('创建 run 使用当前绑定并刷新任务与报告', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await buttonByText(wrapper, '新建 run').trigger('click')
    await buttonByText(wrapper, '创建 run').trigger('click')
    await flushPromises()

    expect(api.createEvalTask).toHaveBeenCalledWith({
      configLabel: 'v3',
      indexLabel: 'v7',
      datasetLabel: 'v4',
      presetId: ''
    })
    expect(api.refreshTasks).toHaveBeenCalledTimes(1)
    expect(api.refreshReport).toHaveBeenCalledTimes(1)
    expect(wrapper.findComponent(TasksStub).exists()).toBe(true)
  })
})
