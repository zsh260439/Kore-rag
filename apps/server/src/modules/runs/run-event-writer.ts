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

// RED STUB：事件不递增、不拦截终态后写入。
export class RunEventWriter {
  readonly events: RunEvent[] = []

  constructor(
    private readonly runId: string,
    private readonly now: () => string
  ) {}

  emit(type: RunEventType, data: Record<string, unknown>): RunEvent {
    const event: RunEvent = { v: 1, runId: this.runId, seq: 0, type, occurredAt: this.now(), data }
    this.events.push(event)
    return event
  }

  get terminalType(): RunEventType | null {
    return this.events.find((event) => TERMINAL_EVENT_TYPES.includes(event.type))?.type ?? null
  }

  ndjson(): string {
    return this.events.map((event) => JSON.stringify(event)).join('\n') + '\n'
  }
}
