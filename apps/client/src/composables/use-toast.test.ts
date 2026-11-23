import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from './use-toast'

describe('TOAST 生命周期', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('push 立即出现，约 2.2s 后自动关闭', () => {
    const { toasts, push } = useToast()

    push('已复制回答')
    expect(toasts.value.map((item) => item.text)).toEqual(['已复制回答'])

    vi.advanceTimersByTime(2199)
    expect(toasts.value).toHaveLength(1)

    vi.advanceTimersByTime(1)
    expect(toasts.value).toHaveLength(0)
  })

  it('多条 toast 各自独立计时', () => {
    const { toasts, push } = useToast()

    push('第一条')
    vi.advanceTimersByTime(1000)
    push('第二条')

    vi.advanceTimersByTime(1200)
    expect(toasts.value.map((item) => item.text)).toEqual(['第二条'])

    vi.advanceTimersByTime(1000)
    expect(toasts.value).toHaveLength(0)
  })
})