import type { RunPayload, RunSnapshot, RunStatus } from '@kore/share-type'
import type { RunEvent } from '../modules/runs/run-event-writer.js'

/** 一次已受理 run 的进程内登记项；终态后事件与 payload 供流订阅与查询读取。 */
export interface TrackedRun {
  runId: string
  queueId: string
  conversationId: string
  snapshot: RunSnapshot
  controller: AbortController
  status: RunStatus
  events: RunEvent[]
  payload: RunPayload | null
  readonly settled: Promise<void>
}

interface TrackedEntry extends TrackedRun {
  resolveSettled: () => void
}

/**
 * run 登记表：进程内内存实现（无 DB/Redis，P3 持久化落地后替换为存储适配器）。
 * 订阅者通过 waitFor 等待终态；取消只 abort 信号，终态由执行器落定。
 */
export class RunTracker {
  private readonly runs = new Map<string, TrackedEntry>()

  register(snapshot: RunSnapshot, queueId: string, controller: AbortController): TrackedRun {
    let resolveSettled: () => void = () => undefined
    const settled = new Promise<void>((resolve) => {
      resolveSettled = resolve
    })
    const entry: TrackedEntry = {
      runId: snapshot.runId,
      queueId,
      conversationId: snapshot.conversationId,
      snapshot,
      controller,
      status: 'run',
      events: [],
      payload: null,
      settled,
      resolveSettled
    }
    this.runs.set(entry.runId, entry)
    return entry
  }

  attach(runId: string): TrackedRun | undefined {
    return this.runs.get(runId)
  }

  list(): TrackedRun[] {
    return [...this.runs.values()]
  }

  complete(runId: string, events: RunEvent[], payload: RunPayload, status: RunStatus): void {
    const run = this.runs.get(runId)
    if (run === undefined) return
    run.events = events
    run.payload = payload
    run.status = status
    run.resolveSettled()
  }

  cancel(runId: string): boolean {
    const run = this.runs.get(runId)
    if (run === undefined || run.status !== 'run') return false
    run.controller.abort()
    return true
  }

  async waitFor(runId: string): Promise<TrackedRun | undefined> {
    const run = this.runs.get(runId)
    if (run === undefined) return undefined
    await run.settled
    return run
  }
}
