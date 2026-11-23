import { describe, expect, it } from 'vitest'
import { shouldSendOnEnter } from './composer-keys'

function event(overrides: Partial<Parameters<typeof shouldSendOnEnter>[0]> = {}) {
  return { key: 'Enter', isComposing: false, shiftKey: false, altKey: false, ...overrides }
}

describe('COMPOSER-KEYS Enter 发送判定', () => {
  it('普通 Enter 发送', () => {
    expect(shouldSendOnEnter(event())).toBe(true)
  })

  it('Shift/Alt+Enter 换行，不发送', () => {
    expect(shouldSendOnEnter(event({ shiftKey: true }))).toBe(false)
    expect(shouldSendOnEnter(event({ altKey: true }))).toBe(false)
  })

  it('输入法组字中的 Enter 是选词，不发送', () => {
    expect(shouldSendOnEnter(event({ isComposing: true }))).toBe(false)
  })

  it('非 Enter 键不触发发送', () => {
    expect(shouldSendOnEnter(event({ key: 'a' }))).toBe(false)
  })
})