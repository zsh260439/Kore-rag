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

const GATE_TEXT: Record<GateStatus, string> = {
  pass: '证据覆盖满足本次需求。',
  degraded: '证据覆盖不足，本次不再追加检索，将明确说明缺失范围。',
  blocked: '没有取得可用证据，本次不再追加检索，将明确说明缺失范围。'
}

/**
 * 纯函数：真实 spans/facts + narrativeVersion → 确定文本。
 * 只描述已经发生的阶段；不调用模型，不生成未执行动作，数字全部来自 facts。
 */
export function buildNarrative(input: {
  narrativeId: string
  narrativeVersion: string
  spanId: string
  facts: NarrativeFacts
}): ProcessNarrative {
  const lines = [
    `固定流程 · 单次知识库检索（${input.facts.route}）`,
    `已检索获得 ${input.facts.candidateCount} 条候选，保留 ${input.facts.keptCount} 条证据。`,
    GATE_TEXT[input.facts.gate]
  ]

  if (input.facts.documentNames.length > 0) {
    lines.push(`引用文档：${input.facts.documentNames.join('、')}。`)
  }

  return {
    narrativeId: input.narrativeId,
    narrativeVersion: input.narrativeVersion,
    spanId: input.spanId,
    kind: 'template',
    text: lines.join('\n'),
    facts: input.facts
  }
}

/**
 * 过程区投影：实时流与历史回放使用同一函数，保证两点一致。
 * 三点的生命周期只由 answer.delta 与终态决定，没有最短展示时长。
 */
export function projectProcess(events: RunEvent[], kind: ProcessKind): ProcessView {
  const narrativeText = events
    .filter((event) => event.type === 'process.narrative')
    .map((event) => String(event.data.text))
    .join('\n')
  const answerText = events
    .filter((event) => event.type === 'answer.delta')
    .map((event) => String(event.data.text))
    .join('')
  const terminal = events.find(
    (event) => event.type === 'run.completed' || event.type === 'run.failed' || event.type === 'run.cancelled'
  )

  const phase = resolvePhase(terminal?.type, kind, narrativeText, answerText)

  return {
    kind,
    phase,
    showDots: kind === 'dots' && phase === 'dots',
    narrativeText,
    answerText
  }
}

function resolvePhase(
  terminalType: RunEvent['type'] | undefined,
  kind: ProcessKind,
  narrativeText: string,
  answerText: string
): ProcessView['phase'] {
  if (terminalType === 'run.completed') return 'done'
  if (terminalType === 'run.failed') return 'failed'
  if (terminalType === 'run.cancelled') return 'stopped'
  if (answerText.length > 0) return 'answer'
  if (kind !== 'dots' && narrativeText.length > 0) return 'template'

  return 'dots'
}
