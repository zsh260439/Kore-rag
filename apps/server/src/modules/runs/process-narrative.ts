import type { GateStatus, ProcessKind } from '@kore/share-type'
import type { RunEvent } from './run-event-writer.js'

export interface NarrativeFacts {
  route: string
  candidateCount: number
  keptCount: number
  gate: GateStatus
  documentNames: string[]
  query: string
}

export interface ProcessNarrative {
  narrativeId: string
  narrativeVersion: string
  spanId: string
  kind: 'template'
  text: string
  facts: NarrativeFacts
}

export interface ProcessView {
  kind: ProcessKind
  phase: 'dots' | 'template' | 'answer' | 'stopped' | 'failed' | 'done'
  showDots: boolean
  narrativeText: string
  answerText: string
}

// RED STUB：不生成模板文本。
export function buildNarrative(input: {
  narrativeId: string
  narrativeVersion: string
  spanId: string
  facts: NarrativeFacts
}): ProcessNarrative {
  return { ...input, kind: 'template', text: '' }
}

// RED STUB：永远停在三点点状态。
export function projectProcess(_events: RunEvent[], kind: ProcessKind): ProcessView {
  return { kind, phase: 'dots', showDots: true, narrativeText: '', answerText: '' }
}
