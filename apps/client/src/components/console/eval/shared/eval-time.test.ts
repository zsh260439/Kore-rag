import { describe, expect, it } from 'vitest'
import { formatEvalTime } from './eval-time'

const NOW = new Date(2026, 10, 19, 18, 0)

describe('EVAL-TIME-001 评测台时间展示', () => {
  it('当天只显示时分', () => {
    expect(formatEvalTime('2026-11-19T15:58:00+08:00', NOW)).toBe('15:58')
  })

  it('前一天前缀「昨天」', () => {
    expect(formatEvalTime('2026-11-18T19:12:00+08:00', NOW)).toBe('昨天 19:12')
  })

  it('更早显示月-日 时:分', () => {
    expect(formatEvalTime('2026-11-17T18:20:00+08:00', NOW)).toBe('11-17 18:20')
  })

  it('跨月仍按日历日判断，不按 24 小时窗口', () => {
    const monthStart = new Date(2026, 11, 1, 9, 0)
    expect(formatEvalTime('2026-11-30T23:30:00+08:00', monthStart)).toBe('昨天 23:30')
  })
})
