/**
 * 负责：链路页的纯展示映射——状态点/徽标、JSON token 颜色、时间刻度对齐。
 * 不负责：状态判定、数据加载或 DOM 测量。
 * 被谁调用：TraceConsole 与相关测试。
 */
import { statusStyleOf } from './trace-model'
import type { JsonTokenKind } from './trace-inspector'
import type { TimelineSpanModel } from './trace-view'

export function traceDotClass(status: string | null): string {
  return statusStyleOf(status).dot
}

export function traceChipOf(status: string | null): { label: string; cls: string } {
  const style = statusStyleOf(status)
  return { label: style.chipLabel, cls: style.chipClass }
}

export function tokenClass(kind: JsonTokenKind): string {
  switch (kind) {
    case 'key':
      return 'text-code-key'
    case 'str':
      return 'text-code-str'
    case 'num':
      return 'text-accent'
    case 'lit':
      return 'text-code-lit'
    default:
      return 'text-ink3'
  }
}

export function tickTransform(index: number, count: number): string {
  if (index === 0) return 'none'
  if (index === count - 1) return 'translateX(-100%)'
  return 'translateX(-50%)'
}

/** 顶层阶段总耗时：时间线刻度、占比条、检查器共用同一份求和。 */
export function stageTotalMsOf(stages: TimelineSpanModel[]): number {
  return stages
    .filter((span) => span.level === 0)
    .reduce((sum, span) => sum + (span.ms ?? 0), 0)
}

export function costSegmentsOf(
  stages: TimelineSpanModel[],
  total: number
): Array<{ label: string; ms: number; pct: number; bad: boolean }> {
  return stages
    .filter((span) => span.level === 0)
    .filter((span) => (span.ms ?? 0) > 0)
    .map((span) => ({
      label: span.name,
      ms: span.ms ?? 0,
      pct: total > 0 ? Math.round(((span.ms ?? 0) / total) * 100) : 0,
      bad: span.status === 'error',
    }))
}

export function timelineTicksOf(total: number): Array<{ left: number; text: string }> {
  if (total <= 0) return []
  return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    left: ratio * 100,
    text: ratio === 1 ? `${(total / 1000).toFixed(2)}s` : `${Math.round(total * ratio)}ms`,
  }))
}
