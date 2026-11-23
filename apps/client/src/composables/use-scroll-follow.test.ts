import { describe, expect, it, vi } from 'vitest'
import { useScrollFollow, type ScrollMetrics } from './use-scroll-follow'

function createFollow(metrics: ScrollMetrics[]) {
  const scrollToBottom = vi.fn()
  const api = useScrollFollow({
    getMetrics: () => metrics[0],
    scrollToBottom
  })

  function setMetrics(next: ScrollMetrics) {
    metrics[0] = next
  }

  return { api, scrollToBottom, setMetrics }
}

const FULL: ScrollMetrics = { scrollTop: 0, scrollHeight: 1000, clientHeight: 400 }

describe('THREAD-SCROLL-001 跟随默认状态', () => {
  it('进入消息流默认开启自动跟随', () => {
    const { api } = createFollow([FULL])

    expect(api.follow.value).toBe(true)
  })
})

describe('THREAD-SCROLL-002 新内容贴底', () => {
  it('跟随中 stick 调用贴底', () => {
    const { api, scrollToBottom } = createFollow([FULL])

    api.stick()

    expect(scrollToBottom).toHaveBeenCalledTimes(1)
  })

  it('用户上滑脱离跟随后，stick 不再打断阅读位置', () => {
    const { api, scrollToBottom, setMetrics } = createFollow([FULL])

    setMetrics({ scrollTop: 600, scrollHeight: 1000, clientHeight: 400 })
    api.detach()
    api.stick()

    expect(scrollToBottom).not.toHaveBeenCalled()
  })
})

describe('THREAD-SCROLL-003 滚动锚定裁决', () => {
  it('scrollTop 明显变小（用户上滑）时取消跟随', () => {
    const { api, setMetrics } = createFollow([{ scrollTop: 300, scrollHeight: 1000, clientHeight: 400 }])

    setMetrics({ scrollTop: 270, scrollHeight: 1000, clientHeight: 400 })
    api.onScroll()

    expect(api.follow.value).toBe(false)
  })

  it('回到底部 48px 间隙内恢复自动跟随', () => {
    const { api, setMetrics } = createFollow([{ scrollTop: 100, scrollHeight: 1000, clientHeight: 400 }])
    api.follow.value = false

    setMetrics({ scrollTop: 570, scrollHeight: 1000, clientHeight: 400 })
    api.onScroll()

    expect(api.follow.value).toBe(true)
  })

  it('距底 60px 不算回底，保持脱离状态', () => {
    const { api, setMetrics } = createFollow([{ scrollTop: 100, scrollHeight: 1000, clientHeight: 400 }])
    api.follow.value = false

    setMetrics({ scrollTop: 540, scrollHeight: 1000, clientHeight: 400 })
    api.onScroll()

    expect(api.follow.value).toBe(false)
  })
})

describe('THREAD-SCROLL-004 手动回底', () => {
  it('reattach 恢复跟随并立即贴底', () => {
    const { api, scrollToBottom } = createFollow([FULL])
    api.detach()

    api.reattach()

    expect(api.follow.value).toBe(true)
    expect(scrollToBottom).toHaveBeenCalledTimes(1)
  })
})

describe('THREAD-SCROLL-005 回到底部按钮显隐', () => {
  it('跟随中即使上探也不显示回底按钮', () => {
    const { api } = createFollow([{ scrollTop: 300, scrollHeight: 1000, clientHeight: 400 }])

    expect(api.showJump()).toBe(false)
  })

  it('脱离跟随且距底超过 180px 时显示回底按钮', () => {
    const { api, setMetrics } = createFollow([{ scrollTop: 100, scrollHeight: 1000, clientHeight: 400 }])
    api.detach()

    setMetrics({ scrollTop: 300, scrollHeight: 1000, clientHeight: 400 })

    expect(api.showJump()).toBe(true)
  })

  it('脱离跟随但距底 180px 内不显示回底按钮', () => {
    const { api, setMetrics } = createFollow([{ scrollTop: 100, scrollHeight: 1000, clientHeight: 400 }])
    api.detach()

    setMetrics({ scrollTop: 500, scrollHeight: 1000, clientHeight: 400 })

    expect(api.showJump()).toBe(false)
  })
})
