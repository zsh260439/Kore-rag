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
    const filter = status === undefined ? '' : 'WHERE t.status = $1'
    const result = await this.pool.query(
      `SELECT t.id, t.status,
              CASE WHEN coalesce(d.case_count, 0) = 0
                   THEN CASE WHEN t.status = 'ok' THEN 100 ELSE 0 END
                   ELSE least(100, round(coalesce(results.total, 0)::numeric * 100 / d.case_count))
              END AS progress,
              t.config_label, t.index_label,
              t.dataset_label, t.started_at, t.stage,
              CASE WHEN results.total = 0 THEN NULL
                   ELSE round(results.passed::numeric * 100 / results.total, 1)
              END AS pass_rate,
              trace.p95_seconds,
              coalesce(usage.micros, 0)::numeric / 1_000_000 AS cost_cny
         FROM ${this.table('eval_tasks')} t
         LEFT JOIN ${this.table('eval_dataset_versions')} d ON d.label = t.dataset_label
         LEFT JOIN (
           SELECT task_id, count(*)::int AS total,
                  count(*) FILTER (WHERE passed = true)::int AS passed
             FROM ${this.table('eval_case_runs')} GROUP BY task_id
         ) results ON results.task_id = t.id
         LEFT JOIN (
           SELECT task_id, coalesce(sum(cost_micros), 0)::bigint AS micros
             FROM ${this.table('eval_usage_records')} GROUP BY task_id
         ) usage ON usage.task_id = t.id
         LEFT JOIN LATERAL (
           SELECT percentile_cont(0.95) WITHIN GROUP (ORDER BY spans.ms_total) / 1000.0 AS p95_seconds
             FROM (
               SELECT sum(ms)::double precision AS ms_total
                 FROM ${this.table('eval_trace_spans')}
                WHERE task_id = t.id GROUP BY case_key
             ) spans
         ) trace ON true
         ${filter}
        ORDER BY t.started_at DESC`,
      status === undefined ? [] : [status]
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
         (id, status, progress, config_label, index_label, dataset_label, preset_id, cost_cny, started_at, stage)
       VALUES ($1, 'running', 0, $2, $3, $4, $5, 0, now(), '查询分析')
       RETURNING *`,
      [id, body.configLabel, body.indexLabel, body.datasetLabel, body.presetId ?? '']
    )
    return toRunRow(result.rows[0] as Row)
  }

  async deleteTask(id: string): Promise<void> {
    const result = await this.pool.query(
      `DELETE FROM ${this.table('eval_tasks')} WHERE id = $1`,
      [id]
    )
    if (result.rowCount === 0) throw new EvalTaskNotFoundError()
  }

  async cancelTask(id: string): Promise<EvalRunRow> {
    return this.setTaskStatus(id, 'stop', '用户中止')
  }

  async resumeTask(id: string): Promise<EvalRunRow> {
    return this.setTaskStatus(id, 'running', '')
  }

  async taskDetail(id: string): Promise<EvalTaskDetail> {
    const run = (await this.listTasks()).find((row) => row.id === id)
    if (run === undefined) throw new EvalTaskNotFoundError()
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
    const generation = parts?.get('generation') ?? 0
    const judge = parts?.get('judge') ?? 0
    const retrieval = (parts?.get('embedding') ?? 0) + (parts?.get('rerank') ?? 0)
    const preset = await this.pool.query(
      `SELECT p.name FROM ${this.table('eval_tasks')} t
         LEFT JOIN ${this.table('eval_presets')} p ON p.id = t.preset_id
        WHERE t.id = $1`,
      [id]
    )
    const presetName = (preset.rows[0] as Row | undefined)?.name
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
        preset: presetName === undefined || presetName === null ? '—' : String(presetName)
      },
      cost: {
        generation,
        judge,
        retrieval,
        total: generation + judge + retrieval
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
      `UPDATE ${this.table('eval_tasks')} SET status = $2, stage = $3 WHERE id = $1 RETURNING id`,
      [id, status, stage]
    )
    if (result.rows.length === 0) throw new EvalTaskNotFoundError()
    return (await this.listTasks()).find((row) => row.id === id)!
  }
}
