import { RunQueue } from './run-queue.js'
import { RunTracker } from '../runs/run-tracker.js'
import { AttachmentStore } from './attachment-store.js'
import type { RuntimeStore } from './persistence/runtime-store.js'

export interface ChatServiceDeps {
  now: () => string
  idFactory?: () => string
  /** 运行时持久化存储；缺省为内存实现（fixture / 无 DB 回退）。 */
  store?: RuntimeStore
}

/**
 * chat 模块服务：持有进程内队列、run 登记表与附件元数据 store。
 * 接入 RuntimeStore 后 run / 事件 / 附件元数据落 PG；队列等待项本期仍为内存。
 */
export class ChatService {
  readonly queue: RunQueue
  readonly tracker: RunTracker
  readonly attachments: AttachmentStore

  constructor(deps: ChatServiceDeps) {
    this.queue = new RunQueue({ now: deps.now, idFactory: deps.idFactory })
    this.tracker = new RunTracker(deps.store)
    this.attachments = new AttachmentStore(deps.now, deps.store, deps.idFactory)
  }
}
