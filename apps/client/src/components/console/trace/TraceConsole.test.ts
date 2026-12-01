// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import TraceConsole from './TraceConsole.vue'

const api = vi.hoisted(() => ({
  fetchRuns: vi.fn(),
  fetchRunDetail: vi.fn(),
  rerunRun: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/api/runs', () => ({
  fetchRuns: api.fetchRuns,
  fetchRunDetail: api.fetchRunDetail,
  rerunRun: api.rerunRun,
}))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: api.push }) }))
vi.mock('@/components/ui/AppIcon.vue', () => ({ default: { template: '<i />' } }))
vi.mock('@/components/ui/button', () => ({
  Button: { template: '<button v-bind="$attrs"><slot /></button>' },
}))
vi.mock('@/components/ui/empty', () => ({
  Empty: { template: '<div><slot /></div>' },
  EmptyHeader: { template: '<div><slot /></div>' },
  EmptyTitle: { template: '<div><slot /></div>' },
  EmptyDescription: { template: '<div><slot /></div>' },
}))

const run = (runId: string, query: string, status = 'ok') => ({
  runId,
  conversationId: `conv-${runId}`,
  mode: 'rag' as const,
  think: false,
  processKind: 'dots' as const,
  status,
  query,
  narrativeVersion: null,
  startedAt: '2026-11-26T10:00:00.000Z',
  model: 'qwen-max',
})

const payload = (runId: string) => ({
  trace: {
    id: runId,
    started: '2026-11-26T10:00:00.000Z',
    user: 'local-user',
    ws: 'Kore-Rag',
    model: 'qwen-max',
    q: '温度要求是多少',
    rewritten: null,
    stopEnum: 'sufficient_evidence',
    ans: '答案 [1]',
    tin: 120,
    tout: 80,
    ttft: 268,
    candidateCount: 32,
    recalled: 18,
    kept: 6,
    cites: 1,
    citedDocumentCount: 1,
    gate: { status: 'pass', coverage: null, scopeCoverage: null, factCoverage: null, matchedRequirementIds: [], missingRequirementIds: [], reasonCodes: [] },
  },
  stages: [
    { name: '检索', service: 'retriever', ms: 120, start: 0, status: 'ok', span: `${runId}-s01`, params: {}, input: {}, output: {}, error: null, subs: [] },
  ],
  hits: [],
  citations: [],
  citationErrors: [],
  error: null as { code: string; message: string; stage: string | null } | null,
})

const payloadWithSubs = (runId: string) => ({
  ...payload(runId),
  stages: [
    {
      name: '检索',
      service: 'retriever',
      ms: 120,
      start: 0,
      status: 'ok',
      span: `${runId}-s01`,
      params: {},
      input: {},
      output: {},
      error: null,
      subs: [
        { name: 'bm25', service: 'search', ms: 40, start: 0, status: 'ok', span: `${runId}-s01.1`, params: {}, input: {}, output: {}, error: null, subs: [] },
      ],
    },
    { name: '生成', service: 'llm', ms: 200, start: 120, status: 'ok', span: `${runId}-s02`, params: {}, input: {}, output: {}, error: null, subs: [] },
  ],
})

const hit = (n: number, kept: boolean) => ({
  n,
  chunkId: `chunk-${n}`,
  documentId: `doc-${n}`,
  revisionId: 'rev-1',
  indexVersionId: 'idx-1',
  doc: n === 1 ? '手册.pdf' : '规格.docx',
  ext: 'pdf',
  page: n,
  section: `第 ${n} 节`,
  text: n === 1 ? '片段正文 1，阈值 4 小时。' : '片段正文 2，第 2 节规定阈值 4 小时。',
  bm25: 0.9,
  vec: 0.8,
  rrf: 0.02,
  ce: 0.7,
  kept,
  drop: kept ? null : 'low_score',
  matchedBy: ['bm25'],
})

const payloadWithHits = (runId: string) => ({
  ...payload(runId),
  retrieval: { candidateLimit: 54, attempts: [{ ms: 264 }] },
  hits: [hit(1, true), hit(2, false)],
})

function mountConsole(props: Record<string, unknown> = {}) {
  return mount(TraceConsole, { attachTo: document.body, props })
}

const evalCase = (overrides: Record<string, unknown> = {}) => ({
  id: 'Q01',
  question: 'P1 告警的首次响应时限和止损时限分别是多少？',
  kind: 'fact' as const,
  score: 1,
  passed: true,
  answer: '5 分钟首次响应，30 分钟止损。',
  why: '',
  datasetLabel: 'ops-v3',
  taskId: 'E-1041',
  runId: null,
  answerKind: 'answer' as const,
  spans: [],
  evidence: [],
  ...overrides,
})

describe('TRACE-UI-001 进入默认选中', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问'), run('run-2', '第二问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  it('列表加载完成后自动打开第一条 run', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-1')
    expect(wrapper.find('[data-run-id="run-1"]').attributes('aria-current')).toBe('true')
    expect(wrapper.find('.tr-id').text()).toContain('run-1')
    wrapper.unmount()
  })

  it('空列表不发起详情请求', async () => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [], dropped: 0 })
    const wrapper = mountConsole()
    await flushPromises()

    expect(api.fetchRunDetail).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('列表拉取失败不伪造空列表，显示空态而非默认选中', async () => {
    api.fetchRuns.mockResolvedValue({ ok: false, runs: [], dropped: 0 })
    const wrapper = mountConsole()
    await flushPromises()

    expect(api.fetchRunDetail).not.toHaveBeenCalled()
    expect(wrapper.findAll('[data-run-id]')).toHaveLength(0)
    wrapper.unmount()
  })

  it('有运行因字段不合法被隐藏时显式提示条数，不静默少数据', async () => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问')], dropped: 2 })
    const wrapper = mountConsole()
    await flushPromises()

    expect(wrapper.text()).toContain('2 条运行字段不合法，已隐藏')
    wrapper.unmount()
  })
})

describe('TRACE-UI-010 列表筛选与 Inspector 导航', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({
      ok: true,
      runs: [run('run-1', '第一问', 'ok'), run('run-2', '第二问', 'err')],
      dropped: 0,
    })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payloadWithSubs('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  it('点击状态筛选只保留对应运行，不改变列表选中数据源', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const errFilter = wrapper.findAll('button').find((item) => item.text().trim().startsWith('失败'))
    expect(errFilter).toBeDefined()
    await errFilter?.trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-run-id]').map((node) => node.attributes('data-run-id'))).toEqual(['run-2'])
    wrapper.unmount()
  })

  it('Inspector 下一个/上一个切换选中 span 并更新位置', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const position = () => wrapper.find('.insp-foot .pos').text()
    const start = position()
    expect(start).toMatch(/^\d+ \/ \d+$/)

    const next = wrapper.findAll('button').find((item) => item.text().includes('下一个'))
    await next?.trigger('click')
    await flushPromises()
    expect(position()).not.toBe(start)

    const prev = wrapper.findAll('button').find((item) => item.text().includes('上一个'))
    await prev?.trigger('click')
    await flushPromises()
    expect(position()).toBe(start)
    wrapper.unmount()
  })
})

describe('TRACE-UI-002 重跑', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问'), run('run-2', '第二问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  const clickRerun = async (wrapper: ReturnType<typeof mountConsole>) => {
    const button = wrapper.findAll('button').find((item) => item.text().includes('重跑'))
    expect(button).toBeDefined()
    await button?.trigger('click')
    await flushPromises()
  }

  it('重跑成功后切到新 run 并拉取新详情', async () => {
    api.rerunRun.mockResolvedValue({ ok: true, runId: 'run-new', message: null })

    const wrapper = mountConsole()
    await flushPromises()
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问'), run('run-new', '第一问')], dropped: 0 })
    await clickRerun(wrapper)

    expect(api.rerunRun).toHaveBeenCalledWith(expect.objectContaining({ runId: 'run-1', query: '第一问' }))
    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-new')
    expect(api.push).toHaveBeenCalledWith('已发起重跑 · run-new')
    wrapper.unmount()
  })

  it('重跑返回同一 runId 时强制刷新详情', async () => {
    api.rerunRun.mockResolvedValue({ ok: true, runId: 'run-1', message: null })

    const wrapper = mountConsole()
    await flushPromises()
    api.fetchRunDetail.mockClear()
    await clickRerun(wrapper)

    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-1')
    wrapper.unmount()
  })

  it('重跑失败时透传 message 且不切 run', async () => {
    api.rerunRun.mockResolvedValue({ ok: false, runId: null, message: '队列繁忙' })

    const wrapper = mountConsole()
    await flushPromises()
    api.fetchRunDetail.mockClear()
    await clickRerun(wrapper)

    expect(api.push).toHaveBeenCalledWith('队列繁忙')
    expect(api.fetchRunDetail).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

describe('TRACE-UI-003 执行中续拉', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问', 'run')], dropped: 0 })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  it('run 未终态时续拉，转终态后停止', async () => {
    api.fetchRunDetail
      .mockResolvedValueOnce({ ok: true, status: 'run', payload: null })
      .mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })

    const wrapper = mountConsole()
    await flushPromises()
    expect(wrapper.text()).toContain('链路执行中')

    await vi.advanceTimersByTimeAsync(1500)
    await flushPromises()
    expect(api.fetchRunDetail).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('答案')

    await vi.advanceTimersByTimeAsync(6000)
    expect(api.fetchRunDetail).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('详情请求失败时给出失败态，不显示“暂无链路详情”', async () => {
    api.fetchRunDetail.mockResolvedValue({ ok: false, status: null, payload: null })

    const wrapper = mountConsole()
    await flushPromises()

    expect(wrapper.text()).toContain('链路详情加载失败')
    expect(wrapper.text()).not.toContain('暂无链路详情')
    wrapper.unmount()
  })

  it('续拉达到上限后显示暂停并给出手动刷新，不再假装自动刷新', async () => {
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'run', payload: null })

    const wrapper = mountConsole()
    await flushPromises()
    // 40 次上限 × 1.5s，多推进一轮确认真的停表。
    await vi.advanceTimersByTimeAsync(1500 * 41)
    await flushPromises()

    expect(wrapper.text()).toContain('自动刷新已暂停')
    expect(wrapper.text()).not.toContain('完成后自动刷新')
    const calls = api.fetchRunDetail.mock.calls.length
    await vi.advanceTimersByTimeAsync(6000)
    expect(api.fetchRunDetail.mock.calls.length).toBe(calls)

    const refresh = wrapper.findAll('button').find((b) => b.text() === '刷新')
    expect(refresh).toBeDefined()
    await refresh!.trigger('click')
    await flushPromises()
    expect(api.fetchRunDetail.mock.calls.length).toBe(calls + 1)
    wrapper.unmount()
  })
})

describe('TRACE-UI-004 键盘导航', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({
      ok: true,
      runs: [run('run-1', '第一问'), run('run-2', '第二问'), run('run-3', '第三问')],
      dropped: 0,
    })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  it('列表 ArrowDown 把焦点与选中移到下一条 run', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const first = wrapper.find('[data-run-id="run-1"]')
    await first.trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()

    expect(wrapper.find('[data-run-id="run-2"]').attributes('aria-current')).toBe('true')
    expect(wrapper.find('[data-run-id="run-2"]').element).toBe(document.activeElement)
    wrapper.unmount()
  })
})

describe('TRACE-UI-005 进入动效与失败链路', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('完成态 run 的指标从 0 滚到真实值，结束后回到真实值', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    vi.stubGlobal('matchMedia', () => ({ matches: false }))

    const wrapper = mountConsole()
    await flushPromises()

    const metricValues = () => wrapper.findAll('.mx-i .v').map((node) => node.text())
    // 首帧之前还没有动画帧，展示的是真实终值。
    expect(metricValues()[0]).toBe('0.12s')

    frames.shift()?.(performance.now() + 1)
    await flushPromises()
    // 动画进行中必须严格小于终值，锁定 0 → 真实值 的滚动。
    const mid = Number.parseFloat(metricValues()[0]) * 1000
    expect(mid).toBeLessThan(120)

    frames.shift()?.(performance.now() + 10000)
    await flushPromises()
    expect(metricValues()[0]).toBe('0.12s')
    wrapper.unmount()
  })

  it('失败 run 渲染错误条，带 code / message / stage', async () => {
    const failed = payload('run-1')
    failed.error = { code: 'RETRIEVAL_TIMEOUT', message: '检索阶段失败', stage: 'retrieve' }
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问', 'err')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'err', payload: failed })

    const wrapper = mountConsole()
    await flushPromises()

    const bar = wrapper.find('.erbar')
    expect(bar.exists()).toBe(true)
    expect(bar.text()).toContain('RETRIEVAL_TIMEOUT')
    expect(bar.text()).toContain('检索阶段失败')
    expect(bar.text()).toContain('retrieve')
    expect(wrapper.text()).not.toContain('暂无链路详情')
    wrapper.unmount()
  })
})

describe('TRACE-EVAL-001 评测 Case 来源条', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问'), run('run-2', '第二问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  it('无评测上下文时不渲染来源条', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    expect(wrapper.find('[data-trace-eval-context]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('带评测上下文时渲染来源条：Case ID、问题、判定与分数', async () => {
    const wrapper = mountConsole({ evalContext: evalCase() })
    await flushPromises()

    const bar = wrapper.find('[data-trace-eval-context]')
    expect(bar.exists()).toBe(true)
    expect(bar.text()).toContain('来自评测 Case')
    expect(bar.text()).toContain('Q01')
    expect(bar.text()).toContain('P1 告警的首次响应时限和止损时限分别是多少？')
    expect(bar.text()).toContain('pass · 1.0')
    expect(bar.find('button').text()).toBe('返回 Case 审查')
    wrapper.unmount()
  })

  it('passed 为 null 时显示「—」，不把未知判定当成 pass', async () => {
    const wrapper = mountConsole({ evalContext: evalCase({ passed: null, score: null }) })
    await flushPromises()

    const text = wrapper.find('[data-trace-eval-context]').text()
    expect(text).toContain('— · —')
    expect(text).not.toContain('pass')
    expect(text).not.toContain('fail')
    wrapper.unmount()
  })

  it('失败 Case 显示 fail', async () => {
    const wrapper = mountConsole({ evalContext: evalCase({ passed: false, score: 0.4 }) })
    await flushPromises()

    expect(wrapper.find('[data-trace-eval-context]').text()).toContain('fail · 0.4')
    wrapper.unmount()
  })

  it('点击返回把动作交给父级', async () => {
    const wrapper = mountConsole({ evalContext: evalCase() })
    await flushPromises()

    await wrapper.find('[data-trace-eval-context] button').trigger('click')

    expect(wrapper.emitted('backToCase')).toHaveLength(1)
    wrapper.unmount()
  })
})

describe('TRACE-EVAL-002 按评测 Case 定位 run', () => {
  afterEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  it('run 的问题与 Case 问题一致时直接打开该 run，而不是默认第一条', async () => {
    const question = 'P1 告警的首次响应时限和止损时限分别是多少？'
    api.fetchRuns.mockResolvedValue({
      ok: true,
      runs: [run('run-other', '无关问题'), run('run-match', question)],
      dropped: 0,
    })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-match') })

    const wrapper = mountConsole({ evalContext: evalCase({ question }) })
    await flushPromises()

    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-match')
    expect(wrapper.find('[data-run-id="run-match"]').attributes('aria-current')).toBe('true')
    wrapper.unmount()
  })

  it('runId 精确命中同问题的旧 run，不按列表顺序选新 run', async () => {
    const question = '同一问题出现了两次运行'
    api.fetchRuns.mockResolvedValue({
      ok: true,
      runs: [run('run-new', question), run('run-eval', question)],
      dropped: 0,
    })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-eval') })

    const wrapper = mountConsole({ evalContext: evalCase({ question, runId: 'run-eval' }) })
    await flushPromises()

    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-eval')
    expect(wrapper.find('[data-run-id="run-eval"]').attributes('aria-current')).toBe('true')
    wrapper.unmount()
  })

  it('没有匹配 run 时不退回无关 run，给出诚实空态', async () => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问'), run('run-2', '第二问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })

    const wrapper = mountConsole({ evalContext: evalCase({ question: '库里没有这个问题' }) })
    await flushPromises()

    expect(api.fetchRunDetail).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('没有找到该评测 Case 对应的运行')
    expect(wrapper.find('.tr-id').exists()).toBe(false)
    wrapper.unmount()
  })

  it('空态不锁死列表：点击任意 run 仍能打开该 run 的详情', async () => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问'), run('run-2', '第二问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-2') })

    const wrapper = mountConsole({ evalContext: evalCase({ question: '库里没有这个问题' }) })
    await flushPromises()
    expect(wrapper.text()).toContain('没有找到该评测 Case 对应的运行')

    await wrapper.find('[data-run-id="run-2"]').trigger('click')
    await flushPromises()

    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-2')
    expect(wrapper.text()).not.toContain('没有找到该评测 Case 对应的运行')
    expect(wrapper.find('.tr-id').text()).toContain('run-2')
    wrapper.unmount()
  })

  it('离开评测上下文后空态复位，回到默认选中', async () => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })

    const wrapper = mountConsole({ evalContext: evalCase({ question: '库里没有这个问题' }) })
    await flushPromises()
    expect(wrapper.text()).toContain('没有找到该评测 Case 对应的运行')

    await wrapper.setProps({ evalContext: null })
    await flushPromises()

    expect(wrapper.text()).not.toContain('没有找到该评测 Case 对应的运行')
    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-1')
    wrapper.unmount()
  })

  it('库内没有任何运行时给出「暂无运行」提示，不引导去点空列表', async () => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [], dropped: 0 })

    const wrapper = mountConsole({ evalContext: evalCase({ question: '任何问题' }) })
    await flushPromises()

    expect(wrapper.text()).toContain('暂无运行记录')
    expect(wrapper.text()).not.toContain('从左侧选择一条运行')
    expect(wrapper.text()).not.toContain('左侧列表仍可查看其它运行')
    wrapper.unmount()
  })

  it('runId 不在列表时不退回同问题 run，给出诚实空态', async () => {
    const question = '同一问题出现了两次运行'
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-new', question)], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-new') })

    const wrapper = mountConsole({ evalContext: evalCase({ question, runId: 'run-missing' }) })
    await flushPromises()

    expect(api.fetchRunDetail).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('没有找到该评测 Case 对应的运行')
    wrapper.unmount()
  })

  it('切换 Case 到不存在的 runId 时清掉旧详情，避免把旧 run 冒充新 Case', async () => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })

    const wrapper = mountConsole()
    await flushPromises()
    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-1')

    await wrapper.setProps({ evalContext: evalCase({ question: '第一问', runId: 'run-missing' }) })
    await flushPromises()

    expect(wrapper.text()).toContain('没有找到该评测 Case 对应的运行')
    expect(wrapper.find('.tr-id').exists()).toBe(false)
    wrapper.unmount()
  })

  it('同一 Case 重新进入时重新按上下文定位，不被旧选中劫持', async () => {
    const question = '第二问'
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问'), run('run-2', question)], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-2') })

    const wrapper = mountConsole({ evalContext: null })
    await flushPromises()
    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-1')

    await wrapper.setProps({ evalContext: evalCase({ question }) })
    await flushPromises()

    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-2')
    expect(wrapper.find('[data-run-id="run-2"]').attributes('aria-current')).toBe('true')
    wrapper.unmount()
  })
})

describe('TRACE-UI-006 列表加载与搜索交互', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({
      ok: true,
      runs: [run('run-1', '第一问'), run('run-2', '第二问')],
      dropped: 0,
    })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  it('首屏显示加载中，数据到达后移除', async () => {
    const wrapper = mountConsole()
    expect(wrapper.text()).toContain('加载中…')

    await flushPromises()

    expect(wrapper.text()).not.toContain('加载中…')
    expect(wrapper.find('[data-run-id="run-1"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('筛选无结果时显示「没有匹配的运行」，不残留旧行', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    await wrapper.find('aside[aria-label="运行列表"] input').setValue('库里没有的词')

    expect(wrapper.text()).toContain('没有匹配的运行')
    expect(wrapper.findAll('[data-run-id]')).toHaveLength(0)
    wrapper.unmount()
  })

  it('Esc 清空搜索并恢复全部结果', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    const input = wrapper.find('aside[aria-label="运行列表"] input')
    await input.setValue('库里没有的词')
    expect(wrapper.findAll('[data-run-id]')).toHaveLength(0)

    await input.trigger('keydown', { key: 'Escape' })

    expect((input.element as HTMLInputElement).value).toBe('')
    expect(wrapper.findAll('[data-run-id]')).toHaveLength(2)
    wrapper.unmount()
  })

  it('回车打开当前筛选结果的第一条，而不是列表全局第一条', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    api.fetchRunDetail.mockClear()

    const input = wrapper.find('aside[aria-label="运行列表"] input')
    await input.setValue('第二问')
    await input.trigger('keydown', { key: 'Enter' })
    await flushPromises()

    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-2')
    expect(wrapper.find('[data-run-id="run-2"]').attributes('aria-current')).toBe('true')
    wrapper.unmount()
  })

  it('列表按开始时间倒序，默认选中最新一条', async () => {
    api.fetchRuns.mockResolvedValue({
      ok: true,
      runs: [
        { ...run('run-old', '旧问题'), startedAt: '2026-11-26T09:00:00.000Z' },
        { ...run('run-new', '新问题'), startedAt: '2026-11-26T11:00:00.000Z' },
      ],
      dropped: 0,
    })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-new') })

    const wrapper = mountConsole()
    await flushPromises()

    expect(wrapper.findAll('[data-run-id]')[0].attributes('data-run-id')).toBe('run-new')
    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-new')
    wrapper.unmount()
  })
})

describe('TRACE-UI-007 时间线键盘导航', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payloadWithSubs('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  const selected = (wrapper: ReturnType<typeof mountConsole>) =>
    wrapper.find('.tl-row.bg-soft, .tl-sub.bg-soft').attributes('data-span-key')

  const focusRow = async (wrapper: ReturnType<typeof mountConsole>, key: string) => {
    const row = wrapper.find(`[data-span-key="${key}"]`)
    ;(row.element as HTMLElement).focus()
    await flushPromises()
    return row
  }

  it('Enter / Space 选中当前聚焦行', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    await wrapper.find('[data-span-key="1"]').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(selected(wrapper)).toBe('1')

    await wrapper.find('[data-span-key="0"]').trigger('keydown', { key: ' ' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    wrapper.unmount()
  })

  it('上下键在阶段与子步骤之间移动并接管焦点', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const first = await focusRow(wrapper, '0')
    await first.trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0.0')
    expect(document.activeElement).toBe(wrapper.find('[data-span-key="0.0"]').element)

    const sub = await focusRow(wrapper, '0.0')
    await sub.trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(selected(wrapper)).toBe('1')
    expect(document.activeElement).toBe(wrapper.find('[data-span-key="1"]').element)

    const last = await focusRow(wrapper, '1')
    await last.trigger('keydown', { key: 'ArrowUp' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0.0')
    expect(document.activeElement).toBe(wrapper.find('[data-span-key="0.0"]').element)
    wrapper.unmount()
  })

  it('右键进子步骤，左键回父阶段', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const parent = await focusRow(wrapper, '0')
    await parent.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0.0')
    expect(document.activeElement).toBe(wrapper.find('[data-span-key="0.0"]').element)

    const sub = await focusRow(wrapper, '0.0')
    await sub.trigger('keydown', { key: 'ArrowLeft' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    expect(document.activeElement).toBe(wrapper.find('[data-span-key="0"]').element)
    wrapper.unmount()
  })

  it('越界的上下左右不移动选中，也不夺走焦点', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const first = await focusRow(wrapper, '0')
    await first.trigger('keydown', { key: 'ArrowUp' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    expect(document.activeElement).toBe(first.element)

    const last = await focusRow(wrapper, '1')
    await last.trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    expect(document.activeElement).toBe(last.element)

    const sub = await focusRow(wrapper, '0.0')
    await sub.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    expect(document.activeElement).toBe(sub.element)

    const parent = await focusRow(wrapper, '0')
    await parent.trigger('keydown', { key: 'ArrowLeft' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    expect(document.activeElement).toBe(parent.element)
    wrapper.unmount()
  })
})

describe('TRACE-UI-008 减弱动效', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('prefers-reduced-motion 时不启动指标滚动，直接显示真实值', async () => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const matchMedia = vi.fn(() => ({ matches: true }))
    vi.stubGlobal('matchMedia', matchMedia)

    const wrapper = mountConsole()
    await flushPromises()

    const settled = wrapper.findAll('.mx-i .v').map((node) => node.text())
    expect(settled[0]).toBe('0.12s')
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')

    // 虚拟列表自身也用 rAF；在动画中段推进所有帧。若 reduced-motion 分支失效，
    // 指标会被改成中间值（约 20%），这里就会失败。
    for (const frame of frames.splice(0)) frame(performance.now() + 100)
    await flushPromises()

    expect(wrapper.findAll('.mx-i .v').map((node) => node.text())).toEqual(settled)
    wrapper.unmount()
  })
})

describe('TRACE-UI-009 命中片段与证据原文', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payloadWithHits('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  const sheet = () => document.body.querySelector('[data-trace-evidence]')

  it('未保留片段有灰色底纹，保留片段没有', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const rows = wrapper.findAll('.hit-row')
    expect(rows[0].classes()).not.toContain('hit-off')
    expect(rows[1].classes()).toContain('hit-off')
    wrapper.unmount()
  })

  it('点击片段打开证据原文：真实文档、页码、定位与正文', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    await wrapper.findAll('.hit-row')[1].trigger('click')
    await flushPromises()

    const panel = sheet()
    expect(panel).not.toBeNull()
    const text = panel!.textContent?.replace(/\s+/g, ' ') ?? ''
    expect(text).toContain('证据原文')
    expect(text).toContain('规格.docx')
    expect(text).toContain('第 2 页')
    expect(text).toContain('第 2 节')
    expect(text).toContain('chunk-2')
    expect(text).toContain('revision rev-1')
    expect(text).toContain('片段正文 2')
    wrapper.unmount()
  })

  it('详情头不再渲染用户名与工作区两个占位小字', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const meta = wrapper.find('.tr-meta')
    expect(meta.exists()).toBe(true)
    expect(meta.text()).not.toContain('local-user')
    expect(meta.text()).not.toContain('Kore-Rag')
    expect(wrapper.find('[data-trace-model]').text()).toBe('qwen-max')
    wrapper.unmount()
  })

  it('详情头 model 缺失时渲染「—」，不把占位符当模型名', async () => {
    api.fetchRunDetail.mockResolvedValue({
      ok: true,
      status: 'ok',
      payload: { ...payload('run-1'), trace: { ...payload('run-1').trace, model: null } },
    })
    const wrapper = mountConsole()
    await flushPromises()

    expect(wrapper.find('[data-trace-model]').text()).toBe('—')
    wrapper.unmount()
  })

  it('大屏展示检索明细：检索耗时、通道命中与丢弃构成', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const rows = [...wrapper.findAll('[data-trace-retrieval] .iv')].map((row) => row.text())
    expect(rows.join('\n')).toContain('检索耗时')
    expect(rows.join('\n')).toContain('264ms')
    expect(rows.join('\n')).toContain('BM25 命中')
    expect(rows.join('\n')).toContain('向量命中')
    expect(rows.join('\n')).toContain('去重')
    wrapper.unmount()
  })

  it('证据原文高亮命中的确定性字段，未命中片段不高亮', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[1].trigger('click')
    await flushPromises()

    const marks = [...document.body.querySelectorAll('[data-trace-evidence-text] mark')]
    expect(marks.length).toBeGreaterThan(0)
    expect(marks.map((mark) => mark.textContent)).toContain('第 2 节')

    // 定位区的页码、document / revision 也是确定性字段，必须高亮而不是灰字。
    const locate = document.body.querySelector('[data-trace-evidence-locate]')
    expect(locate?.querySelectorAll('mark').length).toBe(4)
    expect(locate?.textContent).toContain('doc-2')
    expect(locate?.textContent).toContain('rev-1')
    wrapper.unmount()
  })

  it('正文与定位区使用各自基准高亮，不互相借用样式类', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    const textMark = document.body.querySelector('[data-trace-evidence-text] mark')
    const locateMark = document.body.querySelector('[data-trace-evidence-locate] mark')
    expect(textMark?.classList.contains('ev-hl-text')).toBe(true)
    expect(textMark?.classList.contains('ev-hl')).toBe(false)
    expect(locateMark?.classList.contains('ev-hl')).toBe(true)
    expect(locateMark?.classList.contains('ev-hl-text')).toBe(false)
    wrapper.unmount()
  })

  it('证据原文不再渲染「文档正文由知识库模块提供」这类说明小字', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    expect(sheet()).not.toBeNull()
    const text = sheet()?.textContent?.replace(/\s+/g, ' ') ?? ''
    expect(text).not.toContain('文档正文由知识库模块提供')
    expect(text).not.toContain('入口由集成层接入后')
    wrapper.unmount()
  })

  it('Enter / Space 也能打开证据原文', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    await wrapper.findAll('.hit-row')[0].trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(sheet()).not.toBeNull()

    document.body.querySelector<HTMLElement>('[aria-label="关闭"]')?.click()
    await flushPromises()
    expect(sheet()).toBeNull()

    await wrapper.findAll('.hit-row')[0].trigger('keydown', { key: ' ' })
    await flushPromises()
    expect(sheet()).not.toBeNull()
    wrapper.unmount()
  })

  it('复制片段写入真实正文并提示', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    const copy = [...document.body.querySelectorAll('button')].find((button) => button.textContent.trim() === '复制片段')
    copy?.click()
    await flushPromises()

    expect(writeText).toHaveBeenCalledWith('片段正文 1，阈值 4 小时。')
    expect(api.push).toHaveBeenCalledWith('片段已复制')
    wrapper.unmount()
  })

  it('「在文档中打开」携带真实 chunk 定位并交给父级', async () => {
    const wrapper = mountConsole({ canOpenDocument: true })
    await flushPromises()
    await wrapper.findAll('.hit-row')[1].trigger('click')
    await flushPromises()

    const open = [...document.body.querySelectorAll('button')].find(
      (button) => button.textContent.trim() === '在文档中打开',
    ) as HTMLButtonElement | undefined

    expect(open?.disabled).toBe(false)
    open?.click()
    await flushPromises()

    expect(wrapper.emitted('openDocument')?.[0]?.[0]).toMatchObject({
      documentId: 'doc-2',
      chunkId: 'chunk-2',
      revisionId: 'rev-1',
      doc: '规格.docx',
      page: 2,
      section: '第 2 节',
      text: '片段正文 2，第 2 节规定阈值 4 小时。',
    })
    wrapper.unmount()
  })

  it('父级未接入文档入口时禁用按钮并说明原因，不留死按钮', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[1].trigger('click')
    await flushPromises()

    const open = document.body.querySelector<HTMLButtonElement>('[data-trace-open-document]')
    expect(open?.disabled).toBe(true)
    expect(open?.title).toContain('集成层接入')
    open?.click()
    await flushPromises()
    expect(wrapper.emitted('openDocument')).toBeUndefined()
    wrapper.unmount()
  })

  it('剪贴板被拒绝时给出失败提示，不留下未处理异常', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    const copy = [...document.body.querySelectorAll('button')].find((button) => button.textContent.trim() === '复制片段')
    copy?.click()
    await flushPromises()

    expect(api.push).toHaveBeenCalledWith('复制失败，请手动选择文本')
    wrapper.unmount()
  })

  it('score / matchedBy / 文档标识缺失时显示「—」且不渲染命中标签', async () => {
    api.fetchRunDetail.mockResolvedValue({
      ok: true,
      status: 'ok',
      payload: {
        ...payload('run-1'),
        hits: [
          {
            ...hit(4, true),
            ce: null,
            rrf: null,
            matchedBy: [],
            documentId: '',
            chunkId: '',
            revisionId: '',
          },
        ],
      },
    })
    const wrapper = mountConsole({ canOpenDocument: true })
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    const text = sheet()?.textContent?.replace(/\s+/g, ' ') ?? ''
    expect(text).toContain('score —')
    expect(text).toContain('document — · revision —')
    expect(document.body.querySelector('[data-trace-evidence-chunk]')?.textContent?.trim()).toBe('—')
    expect(text).not.toContain('命中')

    // 缺失的 documentId / revisionId 不能被包成 mark，否则「—」会被当成确定性字段标亮。
    const locateMarks = [...document.body.querySelectorAll('[data-trace-evidence-locate] mark')].map((mark) =>
      mark.textContent.trim(),
    )
    expect(locateMarks).not.toContain('—')

    const open = document.body.querySelector<HTMLButtonElement>('[data-trace-open-document]')
    expect(open?.disabled).toBe(true)
    expect(open?.title).toContain('缺少文档定位')
    open?.click()
    await flushPromises()
    expect(wrapper.emitted('openDocument')).toBeUndefined()
    wrapper.unmount()
  })

  it('缺少正文、页码、章节时显示「—」，不编造也不高亮占位符', async () => {
    api.fetchRunDetail.mockResolvedValue({
      ok: true,
      status: 'ok',
      payload: {
        ...payload('run-1'),
        hits: [{ ...hit(3, false), page: null, section: null, text: '' }],
      },
    })
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    const text = sheet()?.textContent?.replace(/\s+/g, ' ') ?? ''
    expect(text).toContain('第 — 页')
    expect(text).not.toContain('undefined')

    // 正文与章节为空时必须真的渲染占位符，而不是留空或渲染 undefined。
    const body = document.body.querySelector('[data-trace-evidence-text]')
    expect(body?.textContent?.trim()).toBe('—')
    const locate = document.body.querySelector('[data-trace-evidence-locate]')
    expect(locate?.textContent).toContain('p.—')
    expect(locate?.textContent).toContain('document doc-3 · revision rev-1')

    // 缺失的页码 / 章节不能包成高亮，否则「—」会被当成确定性字段标亮。
    const locateMarks = [...(locate?.querySelectorAll('mark') ?? [])].map((mark) => mark.textContent.trim())
    expect(locateMarks).toEqual(['doc-3', 'rev-1'])
    expect(locateMarks).not.toContain('—')
    wrapper.unmount()
  })
})
