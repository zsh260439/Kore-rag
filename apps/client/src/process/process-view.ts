import { resolveProcessSlot, type ProcessKind, type ProcessSlot, type RunStatus } from '@kore/share-type'

export type ProcessView = ProcessSlot

export interface ProcessInput {
  processKind: ProcessKind
  status: RunStatus
  hasAnswerDelta: boolean
  narrativeText: string
}

/**
 * 过程区投影：只由 run 快照与已到达事件决定，不读 composer 即时开关。
 * 三态判定委托共享内核 resolveProcessSlot，避免客户端/服务端平行实现。
 */
export function resolveProcessView(input: ProcessInput): ProcessView {
  return resolveProcessSlot({
    processKind: input.processKind,
    running: input.status === 'run',
    hasAnswerDelta: input.hasAnswerDelta,
    hasNarrative: input.narrativeText.trim().length > 0
  })
}