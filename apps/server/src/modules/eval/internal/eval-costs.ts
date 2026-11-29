import type { EvalCostBreakdownRow, EvalCostSummary, EvalPriceRow } from '@kore/share-type'
import type { Pool } from 'pg'
import { nullableNum, toCostDayRow, toPriceRow, type Row } from './eval-mappers.js'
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
    const [days, breakdown, months, datasets, usage] = await Promise.all([
      this.costDays(),
      this.costBreakdown(),
      this.pool.query(
        `SELECT run_count, cost_per_question_cny, month_over_month_cny, forecast_cny
           FROM ${this.table('eval_cost_months')}
          ORDER BY month DESC LIMIT 1`
      ),
      this.pool.query(
        `SELECT label, case_count FROM ${this.table('eval_dataset_versions')}`
      ),
      readUsageByTask(this.pool, this.table('eval_usage_records'), runs.map((run) => run.id))
    ])
    const month = months.rows[0] as Row | undefined
    const datasetCaseCounts = new Map(
      (datasets.rows as Row[]).map((row) => [String(row.label), Number(row.case_count)])
    )
    const monthCostCny = breakdown.reduce((sum, row) => sum + row.costCny, 0)
    return {
      monthCostCny,
      runCount: month === undefined ? null : nullableNum(month.run_count),
      costPerQuestionCny: month === undefined ? null : nullableNum(month.cost_per_question_cny),
      monthOverMonthCny: month === undefined ? null : nullableNum(month.month_over_month_cny),
      forecastCny: month === undefined ? null : nullableNum(month.forecast_cny),
      days,
      runs: runs.map((run) => {
        const parts = usage.get(run.id)
        return {
          taskId: run.id,
          configLabel: run.configLabel,
          indexLabel: run.indexLabel,
          caseCount: datasetCaseCounts.get(run.datasetLabel) ?? 0,
          generationCny: parts?.get('generation') ?? 0,
          judgeCny: parts?.get('judge') ?? 0,
          retrievalCny: (parts?.get('embedding') ?? 0) + (parts?.get('rerank') ?? 0),
          totalCny: run.costCny
        }
      }),
      breakdown
    }
  }

  async prices(): Promise<EvalPriceRow[]> {
    const result = await this.pool.query(
      `SELECT * FROM ${this.table('eval_price_versions')} WHERE is_current ORDER BY created_at`
    )
    return (result.rows as Row[]).map((row) =>
      toPriceRow(row, String(row.month_usage_label), nullableNum(row.month_cost_cny))
    )
  }

  async syncPrices(): Promise<EvalPriceRow[]> {
    await this.pool.query(
      `UPDATE ${this.table('eval_price_versions')} SET created_at = now() WHERE is_current`
    )
    return this.prices()
  }

  async costDays(): Promise<EvalCostSummary['days']> {
    const result = await this.pool.query(
      `SELECT day, cost_cny, complete FROM ${this.table('eval_cost_days')} ORDER BY day`
    )
    return (result.rows as Row[]).map(toCostDayRow)
  }

  async costBreakdown(): Promise<EvalCostBreakdownRow[]> {
    const result = await this.pool.query(
      `SELECT operation, month_cost_cny AS cost_cny
         FROM ${this.table('eval_price_versions')} WHERE is_current`
    )
    const rows = result.rows as Row[]
    const total = rows.reduce((sum, row) => sum + Number(row.cost_cny ?? 0), 0)
    return OPERATIONS.map((operation) => {
      const found = rows.find((row) => String(row.operation) === operation)
      const costCny = found === undefined ? 0 : Number(found.cost_cny ?? 0)
      return {
        operation,
        label: COST_LABELS[operation],
        costCny,
        share: total === 0 ? 0 : costCny / total
      }
    })
  }
}
