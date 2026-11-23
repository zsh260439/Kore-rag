import type { ProcessKind, RunStatus } from '@kore/share-type'

export type ProcessView = 'dots' | 'template' | 'hidden'

export interface ProcessInput {
  processKind: ProcessKind
  status: RunStatus
  hasAnswerDelta: boolean
  narrativeText: string
}

/**
 * 过程区投影：只由 run 快照与已到达事件决定，不读 composer 即时开关。
 * reasoning 需真实 ReasoningRecord 才渲染；Agentic 未实施前恒为 hidden，不造假过程。
 */
export function resolveProcessView(input: ProcessInput): ProcessView {
  if (input.processKind === 'template') return input.narrativeText.trim() ? 'template' : 'hidden'
  if (input.processKind === 'reasoning') return 'hidden'
  return input.status === 'run' && !input.hasAnswerDelta ? 'dots' : 'hidden'
}
