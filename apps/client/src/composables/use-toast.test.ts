import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'
import { TOAST_DURATION_MS, useToast } from './use-toast'

vi.mock('vue-sonner', () => ({ toast: vi.fn() }))

describe('TOAST 参数契约', () => {
  beforeEach(() => vi.clearAllMocks())

  it('push 交给 vue-sonner 并带上 2.2s 时长', () => {
    const { push } = useToast()

    push('已复制回答')

    expect(toast).toHaveBeenCalledWith('已复制回答', { duration: TOAST_DURATION_MS })
  })

  it('多次 push 各自独立成条，不合并', () => {
    const { push } = useToast()

    push('第一条')
    push('第二条')

    expect(toast).toHaveBeenCalledTimes(2)
  })
})