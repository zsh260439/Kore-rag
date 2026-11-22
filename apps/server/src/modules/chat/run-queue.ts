import type { RunSnapshot } from '@kore/share-type'
import { NARRATIVE_VERSION, processKindOf } from '@kore/share-type'

export type QueueStatus = 'wait' | 'dispatched' | 'cancelled' | 'done'

/** 排队快照：mode/think/web/rewrite 与 scope 一起固化，编辑只改文本，不改执行选项。 */
export interface QueuedRun {
  queueId: string
  conversationId: string
  position: number
  status: QueueStatus
  steer: boolean
  snapshot: RunSnapshot
  createdAt: string
}

export interface EnqueueInput {
  conversationId: string
  query: string
  options: { mode: 'rag' | 'agentic'; think: boolean; web: boolean; rewrite: boolean }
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

let fallbackSequence = 0

// RED STUB：不维护队列状态，永远没有可派发项。
export class RunQueue {
  private readonly byId = new Map<string, QueuedRun>()

  constructor(private readonly deps: RunQueueDeps) {}

  enqueue(input: EnqueueInput): QueuedRun {
    fallbackSequence += 1
    const queueId = this.deps.idFactory?.() ?? `queue-${fallbackSequence}`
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
    const queued: QueuedRun = {
      queueId,
      conversationId: input.conversationId,
      position: this.byId.size,
      status: 'wait',
      steer: input.steer === true,
      snapshot,
      createdAt: this.deps.now()
    }
    this.byId.set(queueId, queued)
    return queued
  }

  list(conversationId: string): QueuedRun[] {
    return [...this.byId.values()].filter((item) => item.conversationId === conversationId)
  }

  dispatchNext(_conversationId: string): QueuedRun | null {
    return null
  }

  complete(_queueId: string): void {}

  cancel(_queueId: string): void {}

  hasActive(_conversationId: string): boolean {
    return false
  }
}
