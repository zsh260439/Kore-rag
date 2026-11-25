import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Pool } from 'pg'
import type { AttachmentRecord, RunPayload, RunStatus } from '@kore/share-type'
import type { RunEvent } from '../../runs/run-event-writer.js'
import type { PersistedRun, RuntimeStore } from './runtime-store.js'

export interface PgRuntimeStoreDeps {
  pool: Pool
  schema: string
}

/**
 * PG 运行时存储：run / 事件 / 附件元数据落 kore schema。
 * 只做连接、行映射与 upsert，不派生历史视图；分组配对仍由 history-read-model 完成。
 * 写库范围仅限本 schema，public 不触碰。
 */
export class PgRuntimeStore implements RuntimeStore {
  readonly storage = 'pg-meta-only' as const

  constructor(private readonly deps: PgRuntimeStoreDeps) {}

  /** 幂等执行 runtime DDL（kore-runtime v1）；启动装配时调用一次。 */
  async ensureSchema(): Promise<void> {
    const sql = readFileSync(fileURLToPath(new URL('./runtime-schema.sql', import.meta.url)), 'utf8')
    await this.deps.pool.query(sql)
  }

  private get tableRun(): string {
    return `${this.deps.schema}.runs`
  }

  private get tableEvent(): string {
    return `${this.deps.schema}.run_events`
  }

  private get tableAttachment(): string {
    return `${this.deps.schema}.chat_attachments`
  }

  async saveRun(run: PersistedRun): Promise<void> {
    await this.deps.pool.query(
      `INSERT INTO ${this.tableRun}
        (run_id, queue_id, conversation_id, source, status, snapshot, payload, model)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (run_id) DO UPDATE
         SET queue_id = EXCLUDED.queue_id,
             conversation_id = EXCLUDED.conversation_id,
             source = EXCLUDED.source,
             status = EXCLUDED.status,
             snapshot = EXCLUDED.snapshot,
             payload = EXCLUDED.payload,
             model = EXCLUDED.model,
             updated_at = now()`,
      [
        run.runId,
        run.queueId,
        run.conversationId,
        run.source,
        run.status,
        JSON.stringify(run.snapshot),
        run.payload === null ? null : JSON.stringify(run.payload),
        run.payload?.trace.model ?? null
      ]
    )
  }

  async finalizeRun(
    runId: string,
    events: RunEvent[],
    payload: RunPayload,
    status: RunStatus
  ): Promise<void> {
    await this.deps.pool.query(
      `UPDATE ${this.tableRun}
         SET status = $2, payload = $3, model = $4, updated_at = now()
       WHERE run_id = $1`,
      [runId, status, JSON.stringify(payload), payload.trace.model ?? null]
    )
    for (const event of events) {
      await this.appendEvent(event)
    }
  }

  async loadRun(runId: string): Promise<PersistedRun | undefined> {
    const result = await this.deps.pool.query(`SELECT * FROM ${this.tableRun} WHERE run_id = $1`, [runId])
    const row = result.rows[0] as Record<string, unknown> | undefined
    return row === undefined ? undefined : mapRunRow(row)
  }

  async loadAllRuns(): Promise<PersistedRun[]> {
    const result = await this.deps.pool.query(`SELECT * FROM ${this.tableRun} ORDER BY created_at`)
    return (result.rows as Array<Record<string, unknown>>).map(mapRunRow)
  }

  async appendEvent(event: RunEvent): Promise<void> {
    await this.deps.pool.query(
      `INSERT INTO ${this.tableEvent} (run_id, seq, type, occurred_at, data)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (run_id, seq) DO NOTHING`,
      [event.runId, event.seq, event.type, event.occurredAt, JSON.stringify(event.data)]
    )
  }

  async listEvents(runId: string): Promise<RunEvent[]> {
    const result = await this.deps.pool.query(
      `SELECT seq, type, occurred_at, data FROM ${this.tableEvent}
       WHERE run_id = $1 ORDER BY seq`,
      [runId]
    )
    return (result.rows as Array<Record<string, unknown>>).map((row) => ({
      v: 1,
      runId,
      seq: Number(row.seq),
      type: String(row.type) as RunEvent['type'],
      occurredAt: String(row.occurred_at),
      data: (row.data ?? {}) as Record<string, unknown>
    }))
  }

  async saveAttachment(record: AttachmentRecord): Promise<void> {
    await this.deps.pool.query(
      `INSERT INTO ${this.tableAttachment} (id, name, size_bytes, ext, uploaded_at, storage)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE
         SET name = EXCLUDED.name, size_bytes = EXCLUDED.size_bytes,
             ext = EXCLUDED.ext, uploaded_at = EXCLUDED.uploaded_at, storage = EXCLUDED.storage`,
      [record.id, record.name, record.sizeBytes, record.ext, record.uploadedAt, record.storage]
    )
  }

  async listAttachments(): Promise<AttachmentRecord[]> {
    const result = await this.deps.pool.query(
      `SELECT id, name, size_bytes, ext, uploaded_at, storage FROM ${this.tableAttachment} ORDER BY uploaded_at`
    )
    return (result.rows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      sizeBytes: Number(row.size_bytes),
      ext: (row.ext as string | null) ?? null,
      uploadedAt: String(row.uploaded_at),
      storage: row.storage === 'pg-meta-only' ? 'pg-meta-only' : 'memory-fixture'
    }))
  }
}

function mapRunRow(row: Record<string, unknown>): PersistedRun {
  const snapshot = (typeof row.snapshot === 'string' ? JSON.parse(row.snapshot) : row.snapshot) as PersistedRun['snapshot']
  const payload = row.payload === null || row.payload === undefined
    ? null
    : ((typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload) as RunPayload)
  return {
    runId: String(row.run_id),
    queueId: String(row.queue_id),
    conversationId: String(row.conversation_id),
    source: row.source === 'fixture' ? 'fixture' : 'real',
    status: String(row.status) as RunStatus,
    snapshot,
    payload
  }
}
