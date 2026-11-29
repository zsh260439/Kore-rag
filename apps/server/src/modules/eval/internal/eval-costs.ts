import type { EvalCostBreakdownRow, EvalCostSummary, EvalPriceRow } from '@kore/share-type'
import type { Pool } from 'pg'
import { toPriceRow, type Row } from './eval-mappers.js'
import { EvalRepo } from './eval-repo.js'
import { readUsageByTask } from './eval-usage.js'
import type { EvalRuns } from './eval-runs.js'

const COST_LABELS: Record<string, string> = {
  generation: '生成',
  judge: 'Judge',
  embedding: 'Embedding',
  rerank: '重排'
}

const OPERATIONS = ['generation', 'judge', 'embedding', 'rerank'] as const

/** 用量与账单：月度汇总、按 run 归集、单价与日柱。 */
export class EvalCosts extends EvalRepo {
  constructor(
    pool: Pool,
    schema: string,
    private readonly runs: EvalRuns
  ) {
    super(pool, schema)
  }

  async costSummary(): Promise<EvalCostSummary> {
    const runs = await this.runs.listTasks()
    const [days, breakdown, stats, usage, caseCounts] = await Promise.all([
      this.costDays(),
      this.costBreakdown(),
      this.pool.query(
        `SELECT
           (SELECT count(*)::int FROM ${this.table('eval_tasks')}
             WHERE started_at >= date_trunc('month', now())
               AND started_at < date_trunc('month', now()) + interval '1 month') AS run_count,
           (SELECT coalesce(sum(cost_micros), 0)::bigint FROM ${this.table('eval_usage_records')}
             WHERE occurred_at >= date_trunc('month', now())
               AND occurred_at < date_trunc('month', now()) + interval '1 month') AS micros,
           (SELECT coalesce(sum(cost_micros), 0)::bigint FROM ${this.table('eval_usage_records')}
             WHERE occurred_at >= date_trunc('month', now()) - interval '1 month'
               AND occurred_at < date_trunc('month', now())) AS previous_micros,
           (SELECT count(*)::int FROM ${this.table('eval_case_runs')} r
             JOIN ${this.table('eval_tasks')} t ON t.id = r.task_id
             WHERE t.started_at >= date_trunc('month', now())
               AND t.started_at < date_trunc('month', now()) + interval '1 month') AS case_count`
      ),
      readUsageByTask(this.pool, this.table('eval_usage_records'), runs.map((run) => run.id)),
      this.pool.query(
        `SELECT task_id, count(*)::int AS cases FROM ${this.table('eval_case_runs')}
          WHERE task_id = ANY($1) GROUP BY task_id`,
        [runs.map((run) => run.id)]
      )
    ])
    const stat = stats.rows[0] as Row
    const micros = Number(stat.micros)
    const previousMicros = Number(stat.previous_micros)
    const caseCount = Number(stat.case_count)
    const caseCountByTask = new Map(
      (caseCounts.rows as Row[]).map((row) => [String(row.task_id), Number(row.cases)])
    )
    const monthCostCny = breakdown.reduce((sum, row) => sum + row.costCny, 0)
    return {
      monthCostCny,
      runCount: Number(stat.run_count),
      costPerQuestionCny: caseCount === 0 || micros === 0 ? null : micros / 1_000_000 / caseCount,
      monthOverMonthCny: previousMicros === 0 ? null : (micros - previousMicros) / 1_000_000,
      forecastCny: null,
      days,
      runs: runs.map((run) => {
        const parts = usage.get(run.id)
        const generationCny = parts?.get('generation') ?? 0
        const judgeCny = parts?.get('judge') ?? 0
        const retrievalCny = (parts?.get('embedding') ?? 0) + (parts?.get('rerank') ?? 0)
        return {
          taskId: run.id,
          configLabel: run.configLabel,
          indexLabel: run.indexLabel,
          caseCount: caseCountByTask.get(run.id) ?? 0,
          generationCny,
          judgeCny,
          retrievalCny,
          totalCny: generationCny + judgeCny + retrievalCny
        }
      }),
      breakdown
    }
  }

  async prices(): Promise<EvalPriceRow[]> {
    const [result, usage] = await Promise.all([
      this.pool.query(
        `SELECT * FROM ${this.table('eval_price_versions')} WHERE is_current ORDER BY created_at`
      ),
      this.monthUsageByModel()
    ])
    return (result.rows as Row[]).map((row) => {
      const key = modelKey(row)
      const used = usage.get(key)
      return toPriceRow(
        row,
        used === undefined ? '—' : used.label,
        used === undefined ? null : used.costCny
      )
    })
  }

  async syncPrices(): Promise<EvalPriceRow[]> {
    return this.prices()
  }

  async costDays(): Promise<EvalCostSummary['days']> {
    const result = await this.pool.query(
      `SELECT occurred_at::date::text AS day,
              sum(cost_micros)::numeric / 1_000_000 AS cost_cny,
              (occurred_at::date < current_date) AS complete
         FROM ${this.table('eval_usage_records')}
        WHERE occurred_at >= date_trunc('month', now())
          AND occurred_at < date_trunc('month', now()) + interval '1 month'
        GROUP BY occurred_at::date
        ORDER BY occurred_at::date`
    )
    return (result.rows as Row[]).map((row) => ({
      date: String(row.day),
      costCny: Number(row.cost_cny),
      complete: row.complete === true
    }))
  }

  async costBreakdown(): Promise<EvalCostBreakdownRow[]> {
    const result = await this.pool.query(
      `SELECT operation, sum(cost_micros)::numeric / 1_000_000 AS cost_cny
         FROM ${this.table('eval_usage_records')}
        WHERE occurred_at >= date_trunc('month', now())
          AND occurred_at < date_trunc('month', now()) + interval '1 month'
        GROUP BY operation`
    )
    const rows = result.rows as Row[]
    const total = rows.reduce((sum, row) => sum + Number(row.cost_cny ?? 0), 0)
    return OPERATIONS.flatMap((operation) => {
      const found = rows.find((row) => String(row.operation) === operation)
      if (found === undefined) return []
      const costCny = Number(found.cost_cny)
      return [{
        operation,
        label: COST_LABELS[operation],
        costCny,
        share: total === 0 ? 0 : costCny / total
      }]
    })
  }

  private async monthUsageByModel(): Promise<Map<string, { label: string; costCny: number }>> {
    const result = await this.pool.query(
      `SELECT operation, provider, model,
              coalesce(sum(input_tokens), 0)::bigint AS input_tokens,
              coalesce(sum(output_tokens), 0)::bigint AS output_tokens,
              coalesce(sum(cost_micros), 0)::bigint AS micros
         FROM ${this.table('eval_usage_records')}
        WHERE occurred_at >= date_trunc('month', now())
          AND occurred_at < date_trunc('month', now()) + interval '1 month'
        GROUP BY operation, provider, model`
    )
    const usage = new Map<string, { label: string; costCny: number }>()
    for (const row of result.rows as Row[]) {
      const tokens = Number(row.input_tokens) + Number(row.output_tokens)
      usage.set(modelKey(row), {
        label: tokens === 0 ? '—' : `${(tokens / 1_000_000).toFixed(1)}M tok`,
        costCny: Number(row.micros) / 1_000_000
      })
    }
    return usage
  }
}

function modelKey(row: Row): string {
  return `${String(row.operation)}|${String(row.provider)}|${String(row.model)}`
}
