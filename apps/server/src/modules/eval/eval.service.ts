import { fileURLToPath } from 'node:url'
import type { Pool } from 'pg'
import type {
  CreateEvalIndexBody,
  CreateEvalTaskBody,
  EvalActivityRow,
  EvalCaseDetail,
  EvalCaseRow,
  EvalConfigParams,
  EvalConfigState,
  EvalConfigVersionRow,
  EvalCostSummary,
  EvalDatasetVersionRow,
  EvalDocsResponse,
  EvalIndexVersionRow,
  EvalMetricVersionDetail,
  EvalMetricVersionSummary,
  EvalOverview,
  EvalPriceRow,
  EvalPromptRow,
  EvalReport,
  EvalRunRow,
  EvalTaskDetail,
  EvalTodoRow,
  ImportEvalCasesBody,
  SaveEvalPromptBody
} from '@kore/share-type'
import { EvalCatalog } from './internal/eval-catalog.js'
import { EvalCosts } from './internal/eval-costs.js'
import { EvalMetrics } from './internal/eval-metrics.js'
import { EvalReports } from './internal/eval-reports.js'
import { EvalRuns } from './internal/eval-runs.js'
import { EvalVersions } from './internal/eval-versions.js'
import { seedFrozenData, type FrozenSeedResult, type FrozenSplit } from './internal/eval-frozen.js'
import { seedDemoData } from './internal/eval-seed-writer.js'

export { EvalTaskNotFoundError } from './internal/eval-runs.js'
export { EvalVersionNotFoundError } from './internal/eval-versions.js'

export interface EvalServiceDeps {
  pool: Pool
  schema: string
}

/**
 * 评测台服务门面：按领域把 SQL 分到 internal 的 6 个服务，
 * controller 只依赖这一个入口，vpass / 层分仍由 share-type 纯函数计算。
 */
export class EvalService {
  private readonly versions: EvalVersions
  private readonly runs: EvalRuns
  private readonly reports: EvalReports
  private readonly costs: EvalCosts
  private readonly catalog: EvalCatalog
  private readonly metrics: EvalMetrics

  constructor(private readonly deps: EvalServiceDeps) {
    this.versions = new EvalVersions(deps.pool, deps.schema)
    this.runs = new EvalRuns(deps.pool, deps.schema)
    this.costs = new EvalCosts(deps.pool, deps.schema, this.runs)
    this.reports = new EvalReports(deps.pool, deps.schema)
    this.catalog = new EvalCatalog(deps.pool, deps.schema, this.versions)
    this.metrics = new EvalMetrics(deps.pool, deps.schema, this.costs, this.runs)
  }

  async seedDemo(today = new Date()): Promise<void> {
    if (process.env.NODE_ENV !== 'test' && process.env.KORE_EVAL_SEED_DEMO !== '1') {
      throw new Error('seedDemo 只用于测试或显式开启 KORE_EVAL_SEED_DEMO=1 的演示库')
    }
    await seedDemoData(this.deps.pool, this.deps.schema, today)
  }

  async seedFrozen(
    dir = fileURLToPath(new URL('../../../../../docs/eval/frozen', import.meta.url)),
    currentSplit: FrozenSplit = 'smoke'
  ): Promise<FrozenSeedResult[]> {
    return seedFrozenData(this.deps.pool, this.deps.schema, dir, { currentSplit })
  }

  overview(): Promise<EvalOverview> {
    return this.metrics.overview()
  }

  metricVersions(): Promise<EvalMetricVersionSummary[]> {
    return this.metrics.metricVersions()
  }

  metricVersion(id: string): Promise<EvalMetricVersionDetail> {
    return this.metrics.metricVersion(id)
  }

  activities(): Promise<EvalActivityRow[]> {
    return this.metrics.activities()
  }

  todos(): Promise<EvalTodoRow[]> {
    return this.metrics.todos()
  }

  listTasks(status?: string): Promise<EvalRunRow[]> {
    return this.runs.listTasks(status)
  }

  createTask(body: CreateEvalTaskBody): Promise<EvalRunRow> {
    return this.runs.createTask(body)
  }

  deleteTask(id: string): Promise<void> {
    return this.runs.deleteTask(id)
  }

  cancelTask(id: string): Promise<EvalRunRow> {
    return this.runs.cancelTask(id)
  }

  resumeTask(id: string): Promise<EvalRunRow> {
    return this.runs.resumeTask(id)
  }

  taskDetail(id: string): Promise<EvalTaskDetail> {
    return this.runs.taskDetail(id)
  }

  latestFinishedTaskId(): Promise<string | undefined> {
    return this.runs.latestFinishedTaskId()
  }

  report(taskId: string): Promise<EvalReport> {
    return this.reports.report(taskId)
  }

  cases(passed?: boolean, taskId?: string): Promise<EvalCaseRow[]> {
    return this.reports.cases(passed, taskId)
  }

  caseDetail(caseKey: string, taskId?: string): Promise<EvalCaseDetail> {
    return this.reports.caseDetail(caseKey, taskId)
  }

  configState(): Promise<EvalConfigState> {
    return this.versions.configState()
  }

  saveConfig(params: EvalConfigParams): Promise<EvalConfigVersionRow> {
    return this.versions.saveConfig(params)
  }

  rollbackConfig(label: string): Promise<EvalConfigVersionRow> {
    return this.versions.rollbackConfig(label)
  }

  indexVersions(): Promise<EvalIndexVersionRow[]> {
    return this.versions.indexVersions()
  }

  createIndexVersion(body: CreateEvalIndexBody): Promise<EvalIndexVersionRow> {
    return this.versions.createIndexVersion(body)
  }

  activateIndexVersion(id: string): Promise<EvalIndexVersionRow> {
    return this.versions.activateIndexVersion(id)
  }

  prompts(): Promise<EvalPromptRow[]> {
    return this.versions.prompts()
  }

  savePrompt(key: string, body: SaveEvalPromptBody): Promise<EvalPromptRow> {
    return this.versions.savePrompt(key, body)
  }

  rollbackPrompt(key: string, label: string): Promise<EvalPromptRow> {
    return this.versions.rollbackPrompt(key, label)
  }

  datasets(): Promise<EvalDatasetVersionRow[]> {
    return this.catalog.datasets()
  }

  importCases(body: ImportEvalCasesBody): Promise<EvalDatasetVersionRow> {
    return this.catalog.importCases(body)
  }

  docs(): Promise<EvalDocsResponse> {
    return this.catalog.docs()
  }

  costSummary(): Promise<EvalCostSummary> {
    return this.costs.costSummary()
  }

  prices(): Promise<EvalPriceRow[]> {
    return this.costs.prices()
  }

  syncPrices(): Promise<EvalPriceRow[]> {
    return this.costs.syncPrices()
  }
}
