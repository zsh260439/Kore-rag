import { describe, expect, it } from 'vitest'
import { clamp, computePopPosition, POPOVER_WIDTH } from './citation-popover'

const VIEWPORT = { width: 1280, height: 800 }

describe('POPOVER clamp', () => {
  it('数值钳制在上下界内', () => {
    expect(clamp(-8, 12, 928)).toBe(12)
    expect(clamp(1000, 12, 928)).toBe(928)
    expect(clamp(500, 12, 928)).toBe(500)
  })
})

describe('POPOVER 定位', () => {
  it('默认锚点下方展示，left = anchor.left - 24，不翻转', () => {
    const position = computePopPosition({ left: 100, top: 100, bottom: 120 }, VIEWPORT, 150)

    expect(position).toEqual({ left: 76, top: 128, flipped: false })
  })

  it('left 钳制到左边界 12', () => {
    const position = computePopPosition({ left: 0, top: 100, bottom: 120 }, VIEWPORT, 150)

    expect(position.left).toBe(12)
  })

  it('left 钳制到右边界 innerWidth - 340 - 12', () => {
    const position = computePopPosition({ left: 1280, top: 100, bottom: 120 }, VIEWPORT, 150)

    expect(position.left).toBe(VIEWPORT.width - POPOVER_WIDTH - 12)
  })

  it('底部超出视口下边界时翻转到锚点上方', () => {
    const position = computePopPosition({ left: 100, top: 600, bottom: 700 }, VIEWPORT, 150)

    expect(position.flipped).toBe(true)
    expect(position.top).toBe(600 - 150 - 8)
  })

  it('翻转后顶部不小于 10px', () => {
    const position = computePopPosition({ left: 100, top: 20, bottom: 790 }, VIEWPORT, 150)

    expect(position.flipped).toBe(true)
    expect(position.top).toBe(10)
  })
})
