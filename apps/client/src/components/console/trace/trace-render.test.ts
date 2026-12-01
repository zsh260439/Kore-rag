import { describe, expect, it } from 'vitest'
import {
  costSegmentsOf,
  stageTotalMsOf,
  tickTransform,
  timelineTicksOf,
  tokenClass,
  traceChipOf,
  traceDotClass,
} from './trace-render'
import type { TimelineSpanModel } from './trace-view'

function span(overrides: Partial<TimelineSpanModel>): TimelineSpanModel {
  return {
    name: '阶段',
    level: 0,
    ms: 0,
    status: 'ok',
    ...overrides,
  } as TimelineSpanModel
}

describe('TRACE-RENDER 时间线与状态映射', () => {
  it('阶段总耗时只累加顶层阶段，占比按同一总数计算', () => {
    const stages = [
      span({ name: '检索', ms: 100 }),
      span({ name: '生成', ms: 264, status: 'error' }),
      span({ name: '子阶段', ms: 999, level: 1 }),
      span({ name: '零耗时', ms: 0 }),
    ]

    expect(stageTotalMsOf(stages)).toBe(364)
    expect(costSegmentsOf(stages, 364)).toEqual([
      { label: '检索', ms: 100, pct: 27, bad: false },
      { label: '生成', ms: 264, pct: 73, bad: true },
    ])
  })

  it('时间刻度按 0/25/50/75/100% 生成，末端用秒、其余用毫秒', () => {
    expect(timelineTicksOf(1000)).toEqual([
      { left: 0, text: '0ms' },
      { left: 25, text: '250ms' },
      { left: 50, text: '500ms' },
      { left: 75, text: '750ms' },
      { left: 100, text: '1.00s' },
    ])
    expect(timelineTicksOf(0)).toEqual([])
  })

  it('刻度对齐：首尾不出界，中间居中', () => {
    expect(tickTransform(0, 5)).toBe('none')
    expect(tickTransform(2, 5)).toBe('translateX(-50%)')
    expect(tickTransform(4, 5)).toBe('translateX(-100%)')
  })

  it('状态点与 chip 复用同一状态映射，未知状态回退 idle', () => {
    expect(traceDotClass('ok')).toBe('bg-ok')
    expect(traceChipOf('err')).toEqual({ label: 'error', cls: 'bg-errbg text-err' })
    expect(traceDotClass('unknown')).toBe('bg-idle')
    expect(traceChipOf(null)).toEqual({ label: '—', cls: 'bg-tag text-ink4' })
  })

  it('JSON token 颜色固定映射，plain 走正文色', () => {
    expect(tokenClass('key')).toBe('text-code-key')
    expect(tokenClass('str')).toBe('text-code-str')
    expect(tokenClass('num')).toBe('text-accent')
    expect(tokenClass('lit')).toBe('text-code-lit')
    expect(tokenClass('plain')).toBe('text-ink3')
  })
})
