import { describe, expect, it } from 'vitest'
import { conversationGroup, relativeTime } from './conversation-time'

/** 固定基准时刻：2026-11-23 12:00（本地时区）。 */
const NOW = new Date(2026, 10, 23, 12, 0, 0).getTime()

function at(year: number, month: number, day: number, hour: number, minute: number) {
  return new Date(year, month - 1, day, hour, minute, 0).getTime()
}

describe('SIDEBAR-008 会话分组派生', () => {
  it('时间戳缺失时分组为 null，不编造归属', () => {
    expect(conversationGroup(null, NOW)).toBeNull()
  })

  it('同一天归入「今天」', () => {
    expect(conversationGroup(at(2026, 11, 23, 9, 41), NOW)).toBe('今天')
  })

  it('前一天归入「昨天」', () => {
    expect(conversationGroup(at(2026, 11, 22, 18, 2), NOW)).toBe('昨天')
  })

  it('更早日期兜底归入「更早」', () => {
    expect(conversationGroup(at(2026, 11, 12, 10, 0), NOW)).toBe('更早')
  })

  it('跨零点边界：昨天 23:59 相对今天 00:30 仍属「昨天」', () => {
    const midnight = new Date(2026, 10, 23, 0, 30, 0).getTime()
    expect(conversationGroup(at(2026, 11, 22, 23, 59), midnight)).toBe('昨天')
  })
})

describe('SIDEBAR-008 相对时间派生', () => {
  it('时间戳缺失显示 —', () => {
    expect(relativeTime(null, NOW)).toBe('—')
  })

  it('今天显示时分', () => {
    expect(relativeTime(at(2026, 11, 23, 9, 41), NOW)).toBe('09:41')
  })

  it('昨天显示「昨天」', () => {
    expect(relativeTime(at(2026, 11, 22, 18, 2), NOW)).toBe('昨天')
  })

  it('更早日期显示月-日', () => {
    expect(relativeTime(at(2026, 11, 12, 10, 0), NOW)).toBe('11-12')
  })
})
