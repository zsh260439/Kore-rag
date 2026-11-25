import type { AttachmentRecord, RunPayload, RunSnapshot, RunStatus } from '@kore/share-type'
import type { RunEvent } from '../../runs/run-event-writer.js'

/** 已持久化的 run 行：快照 + 终态 payload + 状态；事件经事件表单独读写。 */
export interface PersistedRun {
  runId: string
  queueId: string
  conversationId: string
  source: 'real' | 'fixture'
  status: RunStatus
  snapshot: RunSnapshot
  payload: RunPayload | null
}

/**
 * 运行时持久化端口：run 登记 / 终态落定 / 事件回放 / 附件元数据。
 * PG 实现写 kore schema；内存实现供 fixture 回退与无 DB 环境使用，接口形状一致。
 */
export interface RuntimeStore {
  /** 附件元数据落点标记：memory-fixture=进程内存；pg-meta-only=PG 元数据（内容仍不落盘）。 */
  readonly storage: 'memory-fixture' | 'pg-meta-only'
  /** 受理时登记 run 行（状态 run，payload 为空）。 */
  saveRun(run: PersistedRun): Promise<void>
  /** 终态落定：写入事件、payload 与终态状态。 */
  finalizeRun(runId: string, events: RunEvent[], payload: RunPayload, status: RunStatus): Promise<void>
  loadRun(runId: string): Promise<PersistedRun | undefined>
  loadAllRuns(): Promise<PersistedRun[]>
  appendEvent(event: RunEvent): Promise<void>
  listEvents(runId: string): Promise<RunEvent[]>
  saveAttachment(record: AttachmentRecord): Promise<void>
  listAttachments(): Promise<AttachmentRecord[]>
}
