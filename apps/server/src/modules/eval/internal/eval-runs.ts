import type { CreateEvalTaskBody, EvalRunRow, EvalTaskDetail } from '@kore/share-type'
import { num, toRunRow, type Row } from './eval-mappers.js'
import { EvalRepo } from './eval-repo.js'
import { readUsageByTask } from './eval-usage.js'

export class EvalTaskNotFoundError extends Error {
  constructor(message = '评测任务不存在') {
    super(message)
    this.name = 'EvalTaskNotFoundError'
  }
}

/** 评测任务：列表、状态流转、阶段耗时与真实成本分项。 */
export class EvalRuns extends EvalRepo {
  async listTasks(status?: string): Promise<EvalRunRow[]> {
    const result =
      status === undefined
        ? await this.pool.query(
            `SELECT * FROM ${this.table('eval_tasks')} ORDER BY started_at DESC`
          )
        : await this.pool.query(
            `SELECT * FROM ${this.table('eval_tasks')} WHERE status = $1 ORDER BY started_at DESC`,
            [status]
          )
    return (result.rows as Row[]).map(toRunRow)
  }

  async createTask(body: CreateEvalTaskBody): Promise<EvalRunRow> {
    const next = await this.pool.query(
      `SELECT max(CAST(substring(id from 3) AS integer)) AS n
         FROM ${this.table('eval_tasks')} WHERE id LIKE 'E-%'`
    )
    const id = `E-${Number((next.rows[0] as Row).n ?? 1041) + 1}`
    const result = await this.pool.query(
      `INSERT INTO ${this.table('eval_tasks')}
         (id, status, progress, config_label, index_label, dataset_label, cost_cny, started_at, stage)
       VALUES ($1, 'running', 0, $2, $3, $4, 0, now(), '查询分析')
       RETURNING *`,
      [id, body.configLabel, body.indexLabel, body.datasetLabel]
    )
    return toRunRow(result.rows[0] as Row)
  }

  async deleteTask(id: string): Promise<void> {
    await this.pool.query(`DELETE FROM ${this.table('eval_tasks')} WHERE id = $1`, [id])
  }

  async cancelTask(id: string): Promise<EvalRunRow> {
    return this.setTaskStatus(id, 'stop', '用户中止')
  }

  async resumeTask(id: string): Promise<EvalRunRow> {
    return this.setTaskStatus(id, 'running', '')
  }

  async taskDetail(id: string): Promise<EvalTaskDetail> {
    const result = await this.pool.query(
      `SELECT * FROM ${this.table('eval_tasks')} WHERE id = $1`,
      [id]
    )
    if (result.rows.length === 0) throw new EvalTaskNotFoundError()
    const run = toRunRow(result.rows[0] as Row)
    const dataset = await this.pool.query(
      `SELECT case_count FROM ${this.table('eval_dataset_versions')} WHERE label = $1`,
      [run.datasetLabel]
    )
    const total = dataset.rows.length === 0 ? 0 : Number((dataset.rows[0] as Row).case_count)
    // 已完成题数以该 run 真正落库的逐题结果为准，不从 progress 百分比反推。
    const finished = await this.pool.query(
      `SELECT count(*)::int AS c FROM ${this.table('eval_case_runs')} WHERE task_id = $1`,
      [id]
    )
    const done = num((finished.rows[0] as Row).c)
    const spans = await this.pool.query(
      `SELECT name, avg(ms)::numeric(10, 2) AS ms, min(sort_order) AS sort_order
         FROM ${this.table('eval_trace_spans')}
        WHERE task_id = $1
        GROUP BY name
        ORDER BY min(sort_order)`,
      [id]
    )
    const spansRows = spans.rows as Row[]
    const totalMs = spansRows.reduce((sum, row) => sum + num(row.ms), 0)
    const stages = spansRows.map((row) => ({
      name: String(row.name),
      doneCount: done,
      totalCount: total,
      ms: num(row.ms)
    }))
    const slowest = stages.reduce((best, row) => (row.ms > best.ms ? row : best), stages[0])
    const usage = await readUsageByTask(this.pool, this.table('eval_usage_records'), [id])
    const parts = usage.get(id)
    return {
      run,
      stages,
      bottleneck:
        slowest === undefined
          ? '—'
          : `${slowest.name}占 ${Math.round((slowest.ms / totalMs) * 100)}% 耗时（${slowest.ms}ms / ${totalMs}ms），为当前瓶颈。`,
      bindings: {
        config: run.configLabel,
        index: run.indexLabel,
        dataset: run.datasetLabel,
        preset: '—'
      },
      cost: {
        // EvalTaskDetail.cost 在 share-type 固定为 number；无 usage 记录时只能给 0，
        // 该契约缺口已在 docs/evidence/EVAL-REVIEW.md 登记，本 lane 不改 share-type。
        generation: parts?.get('generation') ?? 0,
        judge: parts?.get('judge') ?? 0,
        retrieval: (parts?.get('embedding') ?? 0) + (parts?.get('rerank') ?? 0),
        total: run.costCny
      }
    }
  }

  async latestFinishedTaskId(): Promise<string | undefined> {
    const result = await this.pool.query(
      `SELECT id FROM ${this.table('eval_tasks')}
        WHERE status = 'ok'
          AND EXISTS (SELECT 1 FROM ${this.table('eval_case_runs')} r WHERE r.task_id = eval_tasks.id)
        ORDER BY started_at DESC LIMIT 1`
    )
    return result.rows.length === 0 ? undefined : String((result.rows[0] as Row).id)
  }

  private async setTaskStatus(
    id: string,
    status: EvalRunRow['status'],
    stage: string
  ): Promise<EvalRunRow> {
    const result = await this.pool.query(
      `UPDATE ${this.table('eval_tasks')} SET status = $2, stage = $3 WHERE id = $1 RETURNING *`,
      [id, status, stage]
    )
    if (result.rows.length === 0) throw new EvalTaskNotFoundError()
    return toRunRow(result.rows[0] as Row)
  }
}
