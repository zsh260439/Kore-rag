export type RunEventType =
  | 'run.accepted'
  | 'stage.started'
  | 'stage.completed'
  | 'route.decided'
  | 'process.narrative'
  | 'retrieval.completed'
  | 'evidence.completed'
  | 'citations.ready'
  | 'answer.delta'
  | 'heartbeat'
  | 'stream.metrics'
  | 'run.completed'
  | 'run.failed'
  | 'run.cancelled'

export interface RunEvent {
  v: 1
  runId: string
  seq: number
  type: RunEventType
  occurredAt: string
  data: Record<string, unknown>
}

export const TERMINAL_EVENT_TYPES: RunEventType[] = ['run.completed', 'run.failed', 'run.cancelled']

/** 统一的 NDJSON 序列化，写入器与 smoke/导出脚本共用一份规则。 */
export function toNdjson(events: RunEvent[]): string {
  return events.map((event) => JSON.stringify(event)).join('\n') + '\n'
}

/**
 * 单次 run 的事件写入器：seq 单调递增，终态互斥且必须最后写入。
 * 终态之后再写事件直接抛错，避免“完成后又冒出 answer.delta”的错序。
 */
export class RunEventWriter {
  private readonly buffer: RunEvent[] = []

  constructor(
    private readonly runId: string,
    private readonly now: () => string
  ) {}

  get events(): RunEvent[] {
    return [...this.buffer]
  }

  get terminalType(): RunEventType | null {
    return this.buffer.find((event) => TERMINAL_EVENT_TYPES.includes(event.type))?.type ?? null
  }

  emit(type: RunEventType, data: Record<string, unknown>): RunEvent {
    if (this.terminalType !== null) {
      throw new Error(`run ${this.runId} 已进入终态 ${this.terminalType}，禁止继续写入 ${type}`)
    }

    const event: RunEvent = {
      v: 1,
      runId: this.runId,
      seq: this.buffer.length + 1,
      type,
      occurredAt: this.now(),
      data
    }
    this.buffer.push(event)

    return event
  }

  ndjson(): string {
    return toNdjson(this.buffer)
  }
}
