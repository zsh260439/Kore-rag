import { RunQueue } from './run-queue.js'
import { RunTracker } from '../runs/run-tracker.js'
import { AttachmentStore } from './attachment-store.js'

export interface ChatServiceDeps {
  now: () => string
  idFactory?: () => string
}

/**
 * chat 模块服务：持有进程内队列、run 登记表与附件元数据 store。
 * 三者均为内存实现，重启后丢失；持久化适配器落地后替换本服务内部组装。
 */
export class ChatService {
  readonly queue: RunQueue
  readonly tracker: RunTracker
  readonly attachments: AttachmentStore

  constructor(deps: ChatServiceDeps) {
    this.queue = new RunQueue({ now: deps.now, idFactory: deps.idFactory })
    this.tracker = new RunTracker()
    this.attachments = new AttachmentStore(deps.now)
  }
}
