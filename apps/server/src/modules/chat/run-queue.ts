import { randomUUID } from 'node:crypto'
import type { RunSnapshot } from '@kore/share-type'
import { NARRATIVE_VERSION, assertRunOptions, processKindOf } from '@kore/share-type'
import type { ChatSource } from './chat.types.js'

export type QueueStatus = 'wait' | 'dispatched' | 'cancelled' | 'done'

/** 排队快照：mode/think/web/rewrite 与 scope 一起固化，编辑只改文本，不改执行选项。 */
export interface QueuedRun {
  queueId: string
  conversationId: string
  position: number
  status: QueueStatus
  steer: boolean
  source: ChatSource
  snapshot: RunSnapshot
  createdAt: string
}

export interface EnqueueInput {
  conversationId: string
  query: string
  options: { mode: 'rag' | 'agentic'; think: boolean; web: boolean; rewrite: boolean }
  source: ChatSource
  kbIds: string[]
  documentIds?: string[]
  configVersion: number
  indexVersions: string[]
  promptVersion: string
  steer?: boolean
}

export interface RunQueueDeps {
  now: () => string
  idFactory?: () => string
}

/**
 * 单会话串行队列：同一 conversation 同时最多一个 dispatched；
 * 终态后由 complete() 释放，再按 position 派发下一项。插话只是入队 + 标记下一轮。
 */
export class RunQueue {
  private readonly items: QueuedRun[] = []
  private readonly now: () => string
  private readonly idFactory: () => string

  constructor(deps: RunQueueDeps) {
    this.now = deps.now
    // runId 会持久化到 PG 并作为主键；进程内自增序号在重启后会与旧记录撞键，
    // 触发 saveRun 的 ON CONFLICT 覆盖历史链路。默认改用随机 UUID，保证跨重启唯一。
    this.idFactory = deps.idFactory ?? (() => `queue-${randomUUID()}`)
  }

  enqueue(input: EnqueueInput): QueuedRun {
    // 非法组合在入队前拒绝（API 层映射为 400），不允许进队列后才在执行器里炸掉。
    assertRunOptions(input.options)
    const queueId = this.idFactory()
    const snapshot: RunSnapshot = {
      runId: `run-${queueId}`,
      conversationId: input.conversationId,
      clientMessageId: `msg-${queueId}`,
      mode: input.options.mode,
      think: input.options.think,
      web: input.options.web,
      rewrite: input.options.rewrite,
      kbIds: [...input.kbIds],
      documentIds: [...(input.documentIds ?? [])],
      query: input.query,
      attachments: [],
      configVersion: input.configVersion,
      indexVersions: [...input.indexVersions],
      promptVersion: input.promptVersion,
      narrativeVersion: processKindOf(input.options) === 'template' ? NARRATIVE_VERSION : null
    }

    const siblings = this.list(input.conversationId)
    const queued: QueuedRun = {
      queueId,
      conversationId: input.conversationId,
      position: siblings.length === 0 ? 0 : Math.max(...siblings.map((item) => item.position)) + 1,
      status: 'wait',
      steer: Boolean(input.steer),
      source: input.source,
      snapshot,
      createdAt: this.now()
    }
    this.items.push(queued)

    return queued
  }

  list(conversationId: string): QueuedRun[] {
    return this.items
      .filter((item) => item.conversationId === conversationId)
      .sort((left, right) => left.position - right.position)
  }

  dispatchNext(conversationId: string): QueuedRun | null {
    if (this.hasActive(conversationId)) return null

    const next = this.list(conversationId).find((item) => item.status === 'wait')
    if (next === undefined) return null

    next.status = 'dispatched'

    return next
  }

  complete(queueId: string): void {
    // 终态即出队：队列只保留 wait/dispatched，避免长跑进程内存随 run 数单调增长。
    const index = this.items.findIndex((entry) => entry.queueId === queueId)
    if (index >= 0 && this.items[index].status === 'dispatched') this.items.splice(index, 1)
  }

  cancel(queueId: string): void {
    const index = this.items.findIndex((entry) => entry.queueId === queueId)
    if (index >= 0 && this.items[index].status === 'wait') this.items.splice(index, 1)
  }

  hasActive(conversationId: string): boolean {
    return this.items.some((item) => item.conversationId === conversationId && item.status === 'dispatched')
  }
}
