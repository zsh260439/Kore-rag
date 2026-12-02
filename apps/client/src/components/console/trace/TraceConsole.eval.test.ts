// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
  api,
  run,
  payload,
  mountConsole,
  evalCase
} from './TraceConsole.test-harness'

describe('TRACE 评测 Case 上下文', () => {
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
})

