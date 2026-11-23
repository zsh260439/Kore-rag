import type { ProcessKind } from './run.js'

export type ProcessSlot = 'dots' | 'template' | 'hidden'

export interface ProcessSlotInput {
  processKind: ProcessKind
  running: boolean
  hasAnswerDelta: boolean
  hasNarrative: boolean
}

/**
 * 过程区三态内核唯一事实源：客户端渲染插槽与服务端时间线共用。
 * reasoning 需真实 ReasoningRecord 才渲染；未实施前恒 hidden，不造假过程。
 */
export function resolveProcessSlot(input: ProcessSlotInput): ProcessSlot {
  if (input.processKind === 'reasoning') return 'hidden'
  if (input.processKind === 'template') return input.hasNarrative ? 'template' : 'hidden'
  return input.running && !input.hasAnswerDelta ? 'dots' : 'hidden'
}