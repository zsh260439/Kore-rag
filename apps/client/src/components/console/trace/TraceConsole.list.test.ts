// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
  api,
  run,
  payload,
  payloadWithSubs,
  mountConsole
} from './TraceConsole.test-harness'

describe('TRACE 列表/重跑/续拉/动效', () => {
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
})

