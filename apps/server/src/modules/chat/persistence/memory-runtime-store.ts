import type { AttachmentRecord } from '@kore/share-type'
import type { RunEvent } from '../../runs/run-event-writer.js'
import type { PersistedRun, RuntimeStore } from './runtime-store.js'

/**
 * 内存运行时存储：fixture 回退与无 DB 环境的兜底实现。
 * 接口与 PG 实现一致；重启后数据丢失，仅用于固定旧语义的测试与离线装配。
 */
export class MemoryRuntimeStore implements RuntimeStore {
  readonly storage = 'memory-fixture' as const

  private readonly runs = new Map<string, PersistedRun>()
  private readonly events = new Map<string, RunEvent[]>()
  private readonly attachments: AttachmentRecord[] = []

  async saveRun(run: PersistedRun): Promise<void> {
    this.runs.set(run.runId, run)
  }

  async finalizeRun(runId: string, events: RunEvent[], payload: PersistedRun['payload'], status: PersistedRun['status']): Promise<void> {
    const run = this.runs.get(runId)
    if (run === undefined) return
    this.runs.set(runId, { ...run, payload, status })
    // 终态回传全量事件；按 seq 合并，保留增量阶段已落库的事件，不覆盖。
    const existing = this.events.get(runId) ?? []
    const seen = new Set(existing.map((event) => event.seq))
    for (const event of events) {
      if (!seen.has(event.seq)) existing.push(event)
    }
    this.events.set(runId, existing)
  }

  async loadRun(runId: string): Promise<PersistedRun | undefined> {
    return this.runs.get(runId)
  }

  async loadAllRuns(): Promise<PersistedRun[]> {
    return [...this.runs.values()]
  }

  async appendEvent(event: RunEvent): Promise<void> {
    const list = this.events.get(event.runId) ?? []
    list.push(event)
    this.events.set(event.runId, list)
  }

  async listEvents(runId: string): Promise<RunEvent[]> {
    return [...(this.events.get(runId) ?? [])]
  }

  async saveAttachment(record: AttachmentRecord): Promise<void> {
    this.attachments.push(record)
  }

  async listAttachments(): Promise<AttachmentRecord[]> {
    return [...this.attachments]
  }
}
