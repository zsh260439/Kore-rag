import type {
  RunEventListener,
  RunPayload,
  RunSnapshot,
  RunStatus,
  RunUnsubscribe
} from '@kore/share-type'
import type { RunEvent } from './run-event-writer.js'
import type { RuntimeStore } from '../chat/persistence/runtime-store.js'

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

/** 历史读模型视图：存活登记项与持久化行都投影为该形状，供会话 / run 列表派生。 */
export interface RunView {
  runId: string
  conversationId: string
  snapshot: RunSnapshot
  status: RunStatus
  events: RunEvent[]
  payload: RunPayload | null
}

interface TrackedEntryDeps {
  runId: string
  queueId: string
  conversationId: string
  source: 'real' | 'fixture'
  snapshot: RunSnapshot
  controller: AbortController
}

/**
 * run 登记表：存活项留在进程内 Map（AbortController / settled promise / live 缓冲），
 * run 行 / 事件 / 终态 payload 经 RuntimeStore 落 PG；重启后历史从存储读回。
 * 订阅者通过 waitFor 等待终态；取消只 abort 信号，终态由执行器落定。
 */
export class RunTracker {
  private readonly runs = new Map<string, TrackedEntry>()
  private readonly listeners = new Map<string, Set<RunEventListener>>()

  constructor(private readonly store?: RuntimeStore) {}

  /**
   * 登记 run：必须先 await run 行落库再返回，闭合“事件 INSERT 先于 run 行提交”的 FK 竞态。
   * 调用方在 register resolve 后再启动后台执行器，保证首个 appendEvent 时 run 行已可见。
   */
  async register(deps: TrackedEntryDeps): Promise<TrackedRun> {
    let resolveSettled: () => void = () => undefined
    const settled = new Promise<void>((resolve) => {
      resolveSettled = resolve
    })
    const entry: TrackedEntry = {
      runId: deps.runId,
      queueId: deps.queueId,
      conversationId: deps.conversationId,
      snapshot: deps.snapshot,
      controller: deps.controller,
      status: 'run',
      events: [],
      payload: null,
      settled,
      resolveSettled
    }
    this.runs.set(entry.runId, entry)
    await this.store?.saveRun({
      runId: deps.runId,
      queueId: deps.queueId,
      conversationId: deps.conversationId,
      source: deps.source,
      status: 'run',
      snapshot: deps.snapshot,
      payload: null
    })
    return entry
  }

  attach(runId: string): TrackedRun | undefined {
    return this.runs.get(runId)
  }

  list(): TrackedRun[] {
    return [...this.runs.values()]
  }

  /** 事件落缓冲 + 持久化 + live 广播；终态事件广播后自动解绑该 run 全部订阅者。 */
  publish(event: RunEvent): void {
    const run = this.runs.get(event.runId)
    if (run !== undefined) run.events.push(event)
    void this.store?.appendEvent(event)

    const subscribers = this.listeners.get(event.runId)
    if (subscribers !== undefined) {
      for (const listener of subscribers) listener(event)
    }
    if (event.type === 'run.completed' || event.type === 'run.failed' || event.type === 'run.cancelled') {
      this.listeners.delete(event.runId)
    }
  }

  complete(runId: string, events: RunEvent[], payload: RunPayload, status: RunStatus): void {
    const run = this.runs.get(runId)
    if (run === undefined) return
    run.events = events
    run.payload = payload
    run.status = status
    run.resolveSettled()
    void this.store?.finalizeRun(runId, events, payload, status)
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

  /** 订阅后续 live 事件；不补发历史（历史由 listEvents 同步取回复用）。返回幂等解绑函数。 */
  subscribe(runId: string, listener: RunEventListener): RunUnsubscribe {
    const subscribers = this.listeners.get(runId) ?? new Set<RunEventListener>()
    subscribers.add(listener)
    this.listeners.set(runId, subscribers)
    return () => {
      subscribers.delete(listener)
      if (subscribers.size === 0) this.listeners.delete(runId)
    }
  }

  /** 回放：同步返回存活缓冲事件副本（seq 升序）；无存活项返回空数组，历史由存储层补读。 */
  listEvents(runId: string): RunEvent[] {
    const run = this.runs.get(runId)
    return run === undefined ? [] : [...run.events]
  }
}
