import { ref } from 'vue'

export interface ScrollMetrics {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
}

export interface ScrollFollowOptions {
  getMetrics: () => ScrollMetrics
  scrollToBottom: () => void
  bottomGap?: number
}

const DEFAULT_BOTTOM_GAP = 48
const JUMP_BOTTOM_GAP = 180
const SCROLL_UP_DELTA = 2

/**
 * 消息流跟随裁决：默认贴底跟随；用户上滑脱离后不打断阅读位置，
 * 回到底部间隙内自动恢复跟随。DOM 度量与贴底动作由注入回调提供。
 */
export function useScrollFollow(options: ScrollFollowOptions) {
  const follow = ref(true)
  let lastTop = options.getMetrics().scrollTop

  function atBottom(gap: number = options.bottomGap ?? DEFAULT_BOTTOM_GAP): boolean {
    const metrics = options.getMetrics()
    return metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight <= gap
  }

  function anchor(): void {
    lastTop = options.getMetrics().scrollTop
  }

  function onScroll(): void {
    const { scrollTop } = options.getMetrics()
    if (scrollTop < lastTop - SCROLL_UP_DELTA) follow.value = false
    else if (atBottom()) follow.value = true
    lastTop = scrollTop
  }

  /** 新消息/流式增量：跟随中才即时贴底。 */
  function stick(): void {
    if (!follow.value) return
    options.scrollToBottom()
    anchor()
  }

  function detach(): void {
    follow.value = false
  }

  /** 手动回到底部：恢复跟随并贴底。 */
  function reattach(): void {
    follow.value = true
    options.scrollToBottom()
    anchor()
  }

  /** 回到底部悬浮按钮：脱离跟随且距底超出阈值才显示。 */
  function showJump(): boolean {
    return !follow.value && !atBottom(JUMP_BOTTOM_GAP)
  }

  return { follow, atBottom, onScroll, stick, detach, reattach, showJump }
}
