import type { Pool } from 'pg'
import {
  computeVpass,
  layerScores,
  type EvalActivityRow,
  type EvalMetricVersionDetail,
  type EvalMetricVersionSummary,
  type EvalOverview,
  type EvalTodoRow
} from '@kore/share-type'
import {
  toActivityRow,
  toMetricVersionSummary,
  toTodoRow,
  type Row
} from './eval-mappers.js'
import { EvalRepo } from './eval-repo.js'
import type { EvalCosts } from './eval-costs.js'
import type { EvalRuns } from './eval-runs.js'
import { EvalVersionNotFoundError } from './eval-versions.js'

const EMPTY_METRICS = {
  recallK: null, ctxRecall: null, mrr: null, ctxPrec: null, ndcg: null,
  faith: null, ansRel: null, halluc: null, p95: null, costPerQ: null, fallback: null
}

/** 指标版本、概览聚合、活动与待办。 */
export class EvalMetrics extends EvalRepo {
  constructor(
    pool: Pool,
    schema: string,
    private readonly costs: EvalCosts,
    private readonly runs: EvalRuns
  ) {
    super(pool, schema)
  }

  async overview(): Promise<EvalOverview> {
    const [versions, runs, breakdown, scope] = await Promise.all([
      this.metricVersions(),
      this.runs.listTasks(),
      this.costs.costBreakdown(),
      this.pool.query(
        `SELECT sum(month_cost_cny) AS cost FROM ${this.table('eval_price_versions')} WHERE is_current`
      )
    ])
    const current = versions.at(-1) ?? null
    return {
      vpass: current === null ? null : computeVpass(current.metrics),
      currentVersion: current?.id ?? null,
      layers: current === null ? layerScores(EMPTY_METRICS) : layerScores(current.metrics),
      recentRuns: runs.slice(0, 4),
      monthCostCny: Number((scope.rows[0] as Row).cost ?? 0),
      costBreakdown: breakdown,
      currentScope: {
        caseCount: current?.caseCount ?? null,
        tokensLabel: current?.tokensLabel ?? null,
        costCny: current?.costCny ?? null,
        durationMs: current?.durationMs ?? null
      }
    }
  }

  async metricVersions(): Promise<EvalMetricVersionSummary[]> {
    const result = await this.pool.query(
      `SELECT * FROM ${this.table('eval_metric_versions')} ORDER BY created_at`
    )
    return (result.rows as Row[]).map(toMetricVersionSummary)
  }

  async metricVersion(id: string): Promise<EvalMetricVersionDetail> {
    const versions = await this.pool.query(
      `SELECT * FROM ${this.table('eval_metric_versions')} ORDER BY created_at`
    )
    const rows = (versions.rows as Row[]).map(toMetricVersionSummary)
    const index = rows.findIndex((row) => row.id === id)
    if (index === -1) throw new EvalVersionNotFoundError('指标版本不存在')
    const current = rows[index]
    const previous = rows[index - 1]
    const meta = versions.rows[index] as Row
    const keys = Object.keys(current.metrics) as Array<keyof typeof current.metrics>
    const deltas = Object.fromEntries(
      keys.map((key) => {
        const value = current.metrics[key]
        const before = previous?.metrics[key] ?? null
        return [key, value === null || before === null ? null : value - before]
      })
    ) as EvalMetricVersionDetail['deltas']
    return {
      ...current,
      opt: String(meta.opt),
      files: String(meta.files),
      layers: layerScores(current.metrics),
      deltas
    }
  }

  async activities(): Promise<EvalActivityRow[]> {
    const result = await this.pool.query(
      `SELECT * FROM ${this.table('eval_activity_events')} ORDER BY occurred_at DESC`
    )
    return (result.rows as Row[]).map(toActivityRow)
  }

  async todos(): Promise<EvalTodoRow[]> {
    const result = await this.pool.query(
      `SELECT * FROM ${this.table('eval_todos')} WHERE resolved_at IS NULL ORDER BY sort_order`
    )
    return (result.rows as Row[]).map(toTodoRow)
  }
}
