/** 引用弹窗几何：锚点矩形、视口尺寸与定位结果，纯函数可单测。 */
export interface AnchorRect {
  left: number
  top: number
  bottom: number
}

export interface PopViewport {
  width: number
  height: number
}

export interface PopPosition {
  left: number
  top: number
  flipped: boolean
}

export const POPOVER_WIDTH = 340
const POPOVER_GAP = 8
const POPOVER_MARGIN = 12
const POPOVER_MIN_TOP = 10
const POPOVER_FALLBACK_HEIGHT = 150

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * 按 Demo showPop 规格定位：
 * left = anchor.left - 24，钳制在 12 .. innerWidth - 340 - 12；
 * top = anchor.bottom + 8，若底部超出视口下边界（留 12px 边距）则翻转到 anchor.top - height - 8；
 * 最终 top 不小于 10。
 */
export function computePopPosition(
  anchor: AnchorRect,
  viewport: PopViewport,
  popHeight: number = POPOVER_FALLBACK_HEIGHT
): PopPosition {
  const left = clamp(anchor.left - 24, POPOVER_MARGIN, viewport.width - POPOVER_WIDTH - POPOVER_MARGIN)

  let top = anchor.bottom + POPOVER_GAP
  const flipped = top + popHeight > viewport.height - POPOVER_MARGIN
  if (flipped) top = anchor.top - popHeight - POPOVER_GAP
  top = Math.max(POPOVER_MIN_TOP, top)

  return { left, top, flipped }
}
