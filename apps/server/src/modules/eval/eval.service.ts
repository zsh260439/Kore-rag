import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import {
  computeVpass,
  layerScores,
  type CreateEvalIndexBody,
  type CreateEvalTaskBody,
  type EvalCaseDetail,
  type EvalCaseRow,
  type EvalConfigParams,
  type EvalConfigState,
  type EvalConfigVersionRow,
  type EvalCostSummary,
  type EvalDatasetVersionRow,
  type EvalDocumentRow,
  type EvalDocsResponse,
  type ImportEvalCasesBody,
  type EvalIndexVersionRow,
  type EvalMetricVersionDetail,
  type EvalMetricVersionSummary,
  type EvalOverview,
  type EvalPriceRow,
  type EvalPromptRow,
  type EvalReport,
  type EvalRunRow,
  type EvalTaskDetail,
  type EvalTodoRow,
  type EvalActivityRow,
  type SaveEvalPromptBody
} from '@kore/share-type'
import {
  iso,
  num,
  nullableNum,
  toActivityRow,
  toCaseRow,
  toConfigVersionRow,
  toCostDayRow,
  toDatasetVersionRow,
  toIndexVersionRow,
  toMetricVersionSummary,
  toPresetRow,
  toPriceRow,
  toPromptRow,
  toRunRow,
  toTodoRow,
  type Row
} from './internal/eval-mappers.js'
import { seedDemoData } from './internal/eval-seed-writer.js'

export interface EvalServiceDeps {
  pool: Pool
  schema: string
}

export class EvalTaskNotFoundError extends Error {
  constructor(message = '评测任务不存在') {
    super(message)
    this.name = 'EvalTaskNotFoundError'
  }
}

export class EvalVersionNotFoundError extends Error {
  constructor(message = '版本不存在') {
    super(message)
    this.name = 'EvalVersionNotFoundError'
  }
}

const COST_LABELS: Record<string, string> = {
  generation: '生成',
  judge: 'Judge',
  embedding: 'Embedding',
  rerank: '重排'
}

const METRIC_KINDS = [
  ['fact', '事实查找'],
  ['multi', '多跳 / 对比'],
  ['refusal', '拒答']
] as const

/**
 * 评测台服务：所有字段来自 kore.eval_* 与知识域真实表。
 * vpass / 层分由 share-type 纯函数计算，前端不参与指标推导。
 */
export class EvalService {
  constructor(private readonly deps: EvalServiceDeps) {}

  private table(name: string): string {
    return `${this.deps.schema}.${name}`
  }

  async seedDemo(today = new Date()): Promise<void> {
    await seedDemoData(this.deps.pool, this.deps.schema, today)
  }

  async overview(): Promise<EvalOverview> {
    const [versions, runs, breakdown, scope] = await Promise.all([
      this.metricVersions(),
      this.listTasks(),
      this.costBreakdown(),
      this.deps.pool.query(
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
    const result = await this.deps.pool.query(
      `SELECT * FROM ${this.table('eval_metric_versions')} ORDER BY created_at`
    )
    return (result.rows as Row[]).map(toMetricVersionSummary)
  }

  async metricVersion(id: string): Promise<EvalMetricVersionDetail> {
    const versions = await this.deps.pool.query(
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

  async listTasks(status?: string): Promise<EvalRunRow[]> {
    const result =
      status === undefined
        ? await this.deps.pool.query(
            `SELECT * FROM ${this.table('eval_tasks')} ORDER BY started_at DESC`
          )
        : await this.deps.pool.query(
            `SELECT * FROM ${this.table('eval_tasks')} WHERE status = $1 ORDER BY started_at DESC`,
            [status]
          )
    return (result.rows as Row[]).map(toRunRow)
  }

  async createTask(body: CreateEvalTaskBody): Promise<EvalRunRow> {
    const next = await this.deps.pool.query(
      `SELECT max(CAST(substring(id from 3) AS integer)) AS n
         FROM ${this.table('eval_tasks')} WHERE id LIKE 'E-%'`
    )
    const id = `E-${Number((next.rows[0] as Row).n ?? 1041) + 1}`
    const result = await this.deps.pool.query(
      `INSERT INTO ${this.table('eval_tasks')}
         (id, status, progress, config_label, index_label, dataset_label, cost_cny, started_at, stage)
       VALUES ($1, 'running', 0, $2, $3, $4, 0, now(), '查询分析')
       RETURNING *`,
      [id, body.configLabel, body.indexLabel, body.datasetLabel]
    )
    return toRunRow(result.rows[0] as Row)
  }

  async deleteTask(id: string): Promise<void> {
    await this.deps.pool.query(`DELETE FROM ${this.table('eval_tasks')} WHERE id = $1`, [id])
  }

  async cancelTask(id: string): Promise<EvalRunRow> {
    return this.setTaskStatus(id, 'stop', '用户中止')
  }

  async resumeTask(id: string): Promise<EvalRunRow> {
    return this.setTaskStatus(id, 'running', '')
  }

  async taskDetail(id: string): Promise<EvalTaskDetail> {
    const result = await this.deps.pool.query(
      `SELECT * FROM ${this.table('eval_tasks')} WHERE id = $1`,
      [id]
    )
    if (result.rows.length === 0) throw new EvalTaskNotFoundError()
    const run = toRunRow(result.rows[0] as Row)
    const dataset = await this.deps.pool.query(
      `SELECT case_count FROM ${this.table('eval_dataset_versions')} WHERE label = $1`,
      [run.datasetLabel]
    )
    const total = dataset.rows.length === 0 ? 0 : Number((dataset.rows[0] as Row).case_count)
    const done = Math.round((total * run.progress) / 100)
    const spans = await this.deps.pool.query(
      `SELECT name, ms FROM ${this.table('eval_trace_spans')}
        WHERE case_key = (SELECT case_key FROM ${this.table('eval_trace_spans')} LIMIT 1)
        ORDER BY sort_order`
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
    const generation = Number((run.costCny * 0.72).toFixed(2))
    const judge = Number((run.costCny * 0.18).toFixed(2))
    const retrieval = Number((run.costCny * 0.1).toFixed(2))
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
      cost: { generation, judge, retrieval, total: run.costCny }
    }
  }

  async report(taskId: string): Promise<EvalReport> {
    const task = await this.deps.pool.query(
      `SELECT * FROM ${this.table('eval_tasks')} WHERE id = $1`,
      [taskId]
    )
    if (task.rows.length === 0) throw new EvalTaskNotFoundError()
    const run = toRunRow(task.rows[0] as Row)
    const cases = await this.casesForDataset(run.datasetLabel)
    const scored = cases.filter((item) => item.score !== null)
    const buckets = [0, 0, 0, 0, 0]
    for (const item of scored) {
      buckets[Math.min(4, Math.max(0, Math.floor((item.score as number) / 0.2)))] += 1
    }
    const types = METRIC_KINDS.map(([kind, label]) => {
      const rows = cases.filter((item) => item.kind === kind)
      return {
        kind,
        label,
        count: rows.length,
        passed: rows.filter((item) => item.passed === true).length,
        averageScore:
          rows.length === 0
            ? null
            : rows.reduce((sum, item) => sum + (item.score ?? 0), 0) / rows.length
      }
    })
    const failures = await this.failureRows(taskId)
    return {
      taskId,
      configLabel: run.configLabel,
      indexLabel: run.indexLabel,
      datasetLabel: run.datasetLabel,
      caseCount: cases.length,
      buckets: buckets.map((count, index) => ({
        label: `${(index * 0.2).toFixed(1)}–${((index + 1) * 0.2).toFixed(1)}`,
        count
      })),
      averageScore:
        scored.length === 0
          ? null
          : scored.reduce((sum, item) => sum + (item.score as number), 0) / scored.length,
      failureCount: failures.length,
      types,
      failures
    }
  }

  async cases(passed?: boolean): Promise<EvalCaseRow[]> {
    const rows = await this.casesForDataset(await this.currentDatasetLabel())
    return passed === undefined ? rows : rows.filter((row) => row.passed === passed)
  }

  /**
   * 报告默认绑定最近一次「有逐题结果」的 run：Demo 的报告是 E-1041（已完成），
   * 若取列表首行会落到运行中的 E-1042，失分归因与分层都会是空数据。
   */
  async latestFinishedTaskId(): Promise<string | undefined> {
    const result = await this.deps.pool.query(
      `SELECT id FROM ${this.table('eval_tasks')}
        WHERE status = 'ok'
          AND EXISTS (SELECT 1 FROM ${this.table('eval_case_runs')} r WHERE r.task_id = eval_tasks.id)
        ORDER BY started_at DESC LIMIT 1`
    )
    return result.rows.length === 0 ? undefined : String((result.rows[0] as Row).id)
  }

  async caseDetail(caseKey: string): Promise<EvalCaseDetail> {
    const result = await this.deps.pool.query(
      `SELECT c.*, d.label AS dataset_label
         FROM ${this.table('eval_cases')} c
         JOIN ${this.table('eval_dataset_versions')} d ON d.id = c.dataset_version_id
        WHERE c.case_key = $1
        ORDER BY d.created_at DESC LIMIT 1`,
      [caseKey]
    )
    if (result.rows.length === 0) throw new EvalVersionNotFoundError('Case 不存在')
    const row = result.rows[0] as Row
    const spans = await this.deps.pool.query(
      `SELECT name, ms, note, input, output, tokens
         FROM ${this.table('eval_trace_spans')} WHERE case_key = $1 ORDER BY sort_order`,
      [caseKey]
    )
    const task = await this.deps.pool.query(
      `SELECT task_id FROM ${this.table('eval_case_runs')}
        WHERE case_id = $1 ORDER BY task_id DESC LIMIT 1`,
      [String(row.id)]
    )
    return {
      ...toCaseRow(row),
      answer: String(row.answer),
      why: String(row.why),
      datasetLabel: String(row.dataset_label),
      taskId: task.rows.length === 0 ? '' : String((task.rows[0] as Row).task_id),
      spans: (spans.rows as Row[]).map((item) => ({
        name: String(item.name),
        ms: num(item.ms),
        note: String(item.note),
        input: String(item.input),
        output: String(item.output),
        tokens: num(item.tokens)
      })),
      evidence: row.evidence as EvalCaseDetail['evidence']
    }
  }

  async configState(): Promise<EvalConfigState> {
    const [versions, presets] = await Promise.all([
      this.deps.pool.query(
        `SELECT * FROM ${this.table('eval_config_versions')} ORDER BY created_at DESC`
      ),
      this.deps.pool.query(`SELECT * FROM ${this.table('eval_presets')} ORDER BY sort_order`)
    ])
    const rows = (versions.rows as Row[]).map(toConfigVersionRow)
    const current = rows.find((row) => row.current) ?? null
    return {
      current,
      params: current?.params ?? {},
      versions: rows,
      presets: (presets.rows as Row[]).map(toPresetRow)
    }
  }

  async saveConfig(params: EvalConfigParams): Promise<EvalConfigVersionRow> {
    const label = await this.nextLabel('eval_config_versions')
    const id = randomUUID()
    const note = `阈值 ${params.threshold} · 生成 ${params.maxTokens}`
    await this.deps.pool.query('BEGIN')
    await this.deps.pool.query(
      `UPDATE ${this.table('eval_config_versions')} SET is_current = false WHERE is_current`
    )
    await this.deps.pool.query(
      `INSERT INTO ${this.table('eval_config_versions')} (id, label, note, params, is_current)
       VALUES ($1,$2,$3,$4::jsonb,true)`,
      [id, label, note, JSON.stringify(params)]
    )
    await this.deps.pool.query('COMMIT')
    return { id, label, note, params, createdAt: new Date().toISOString(), createdBy: 'RT', current: true }
  }

  async rollbackConfig(label: string): Promise<EvalConfigVersionRow> {
    const target = await this.deps.pool.query(
      `SELECT * FROM ${this.table('eval_config_versions')} WHERE label = $1`,
      [label]
    )
    if (target.rows.length === 0) throw new EvalVersionNotFoundError('配置版本不存在')
    const row = target.rows[0] as Row
    await this.deps.pool.query('BEGIN')
    await this.deps.pool.query(
      `UPDATE ${this.table('eval_config_versions')} SET is_current = false WHERE is_current`
    )
    await this.deps.pool.query(
      `UPDATE ${this.table('eval_config_versions')} SET is_current = true WHERE id = $1`,
      [String(row.id)]
    )
    await this.deps.pool.query('COMMIT')
    return toConfigVersionRow({ ...row, is_current: true })
  }

  async indexVersions(): Promise<EvalIndexVersionRow[]> {
    const result = await this.deps.pool.query(
      `SELECT * FROM ${this.table('eval_index_versions')} ORDER BY created_at DESC`
    )
    return (result.rows as Row[]).map(toIndexVersionRow)
  }

  async createIndexVersion(body: CreateEvalIndexBody): Promise<EvalIndexVersionRow> {
    const label = await this.nextLabel('eval_index_versions')
    const id = randomUUID()
    await this.deps.pool.query('BEGIN')
    await this.deps.pool.query(
      `UPDATE ${this.table('eval_index_versions')} SET is_current = false WHERE is_current`
    )
    await this.deps.pool.query(
      `INSERT INTO ${this.table('eval_index_versions')}
         (id, label, embedding, dimensions, chunk_size, overlap, splitter, status, is_current)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'dirty',true)`,
      [id, label, body.embedding, body.dimensions, body.chunkSize, body.overlap, body.splitter]
    )
    await this.deps.pool.query('COMMIT')
    return (await this.indexVersions())[0]
  }

  async activateIndexVersion(id: string): Promise<EvalIndexVersionRow> {
    const target = await this.deps.pool.query(
      `SELECT id FROM ${this.table('eval_index_versions')} WHERE id = $1`,
      [id]
    )
    if (target.rows.length === 0) throw new EvalVersionNotFoundError('索引版本不存在')
    await this.deps.pool.query('BEGIN')
    await this.deps.pool.query(
      `UPDATE ${this.table('eval_index_versions')} SET is_current = false WHERE is_current`
    )
    await this.deps.pool.query(
      `UPDATE ${this.table('eval_index_versions')} SET is_current = true WHERE id = $1`,
      [id]
    )
    await this.deps.pool.query('COMMIT')
    return (await this.indexVersions()).find((row) => row.id === id)!
  }

  async prompts(): Promise<EvalPromptRow[]> {
    const [templates, versions] = await Promise.all([
      this.deps.pool.query(
        `SELECT * FROM ${this.table('eval_prompt_templates')} ORDER BY sort_order`
      ),
      this.deps.pool.query(
        `SELECT template_key, label, created_at FROM ${this.table('eval_prompt_versions')}
          ORDER BY created_at DESC`
      )
    ])
    const historyRows = versions.rows as Row[]
    return (templates.rows as Row[]).map((row) =>
      toPromptRow(
        row,
        row.vars as Array<{ key: string; value: string }>,
        historyRows
          .filter((item) => String(item.template_key) === String(row.key))
          .map((item) => ({ label: String(item.label), createdAt: iso(item.created_at) }))
      )
    )
  }

  async savePrompt(key: string, body: SaveEvalPromptBody): Promise<EvalPromptRow> {
    const current = await this.deps.pool.query(
      `SELECT * FROM ${this.table('eval_prompt_templates')} WHERE key = $1`,
      [key]
    )
    if (current.rows.length === 0) throw new EvalVersionNotFoundError('Prompt 模板不存在')
    // 版本号取历史最大值 +1：回退后 current_label 会变小，不能以它为基数，否则撞唯一键。
    const max = await this.deps.pool.query(
      `SELECT max(CAST(substring(label from 2) AS integer)) AS n
         FROM ${this.table('eval_prompt_versions')} WHERE template_key = $1`,
      [key]
    )
    const label = `v${Number((max.rows[0] as Row).n ?? 0) + 1}`
    const vars = body.variables
    await this.deps.pool.query('BEGIN')
    await this.deps.pool.query(
      `INSERT INTO ${this.table('eval_prompt_versions')} (id, template_key, label, body)
       VALUES ($1,$2,$3,$4)`,
      [randomUUID(), key, label, body.body]
    )
    await this.deps.pool.query(
      `UPDATE ${this.table('eval_prompt_templates')}
          SET body = $2, vars = $3::jsonb, current_label = $4 WHERE key = $1`,
      [key, body.body, JSON.stringify(vars), label]
    )
    await this.deps.pool.query('COMMIT')
    return (await this.prompts()).find((row) => row.key === key)!
  }

  async rollbackPrompt(key: string, label: string): Promise<EvalPromptRow> {
    const target = await this.deps.pool.query(
      `SELECT body FROM ${this.table('eval_prompt_versions')}
        WHERE template_key = $1 AND label = $2`,
      [key, label]
    )
    if (target.rows.length === 0) throw new EvalVersionNotFoundError('Prompt 版本不存在')
    await this.deps.pool.query(
      `UPDATE ${this.table('eval_prompt_templates')} SET body = $2, current_label = $3 WHERE key = $1`,
      [key, String((target.rows[0] as Row).body), label]
    )
    return (await this.prompts()).find((row) => row.key === key)!
  }

  async datasets(): Promise<EvalDatasetVersionRow[]> {
    const result = await this.deps.pool.query(
      `SELECT * FROM ${this.table('eval_dataset_versions')} ORDER BY created_at DESC`
    )
    return (result.rows as Row[]).map(toDatasetVersionRow)
  }

  async costSummary(): Promise<EvalCostSummary> {
    const [runs, days, breakdown, months, datasets] = await Promise.all([
      this.listTasks(),
      this.costDays(),
      this.costBreakdown(),
      this.deps.pool.query(
        `SELECT run_count, cost_per_question_cny, month_over_month_cny, forecast_cny
           FROM ${this.table('eval_cost_months')}
          ORDER BY month DESC LIMIT 1`
      ),
      this.deps.pool.query(
        `SELECT label, case_count FROM ${this.table('eval_dataset_versions')}`
      )
    ])
    const month = months.rows[0] as Row | undefined
    const datasetCaseCounts = new Map(
      (datasets.rows as Row[]).map((row) => [String(row.label), num(row.case_count)])
    )
    const monthCostCny = breakdown.reduce((sum, row) => sum + row.costCny, 0)
    const runRows = runs.map((run) => {
      const generationCny = Number((run.costCny * 0.72).toFixed(2))
      const judgeCny = Number((run.costCny * 0.18).toFixed(2))
      return {
        taskId: run.id,
        configLabel: run.configLabel,
        indexLabel: run.indexLabel,
        caseCount: datasetCaseCounts.get(run.datasetLabel) ?? 0,
        generationCny,
        judgeCny,
        retrievalCny: Number((run.costCny - generationCny - judgeCny).toFixed(2)),
        totalCny: run.costCny
      }
    })
    return {
      monthCostCny,
      runCount: month === undefined ? null : nullableNum(month.run_count),
      costPerQuestionCny: month === undefined ? null : nullableNum(month.cost_per_question_cny),
      monthOverMonthCny: month === undefined ? null : nullableNum(month.month_over_month_cny),
      forecastCny: month === undefined ? null : nullableNum(month.forecast_cny),
      days,
      runs: runRows,
      breakdown
    }
  }

  async prices(): Promise<EvalPriceRow[]> {
    const result = await this.deps.pool.query(
      `SELECT * FROM ${this.table('eval_price_versions')} WHERE is_current ORDER BY created_at`
    )
    return (result.rows as Row[]).map((row) =>
      toPriceRow(row, String(row.month_usage_label), nullableNum(row.month_cost_cny))
    )
  }

  async syncPrices(): Promise<EvalPriceRow[]> {
    await this.deps.pool.query(
      `UPDATE ${this.table('eval_price_versions')} SET created_at = now() WHERE is_current`
    )
    return this.prices()
  }

  async activities(): Promise<EvalActivityRow[]> {
    const result = await this.deps.pool.query(
      `SELECT * FROM ${this.table('eval_activity_events')} ORDER BY occurred_at DESC`
    )
    return (result.rows as Row[]).map(toActivityRow)
  }

  async todos(): Promise<EvalTodoRow[]> {
    const result = await this.deps.pool.query(
      `SELECT * FROM ${this.table('eval_todos')} WHERE resolved_at IS NULL ORDER BY sort_order`
    )
    return (result.rows as Row[]).map(toTodoRow)
  }

  /**
   * 文档库：Demo 页头写「30 篇 · 1284 chunks · 索引 v7」，而知识域真实表当前是
   * 真实上传的文档与 chunk。这里只返回真实数据；indexLabel 取当前评测索引版本标签，
   * 不与知识域 chunk 数强行对齐。同一篇文档可能同时存在「带 .md」与「不带后缀」两条记录，
   * 按去掉扩展名的名称归并，避免列表出现重复行。
   */
  async docs(): Promise<EvalDocsResponse> {
    const [documents, chunks, index] = await Promise.all([
      this.deps.pool.query(
        `SELECT min(d.id::text)::uuid AS id,
                regexp_replace(d.name, '\\.[a-z0-9]+$', '') AS base_name,
                max(d.ext) AS ext, max(d.status) AS status, max(d.updated_at) AS updated_at,
                count(c.id)::int AS chunk_count,
                coalesce(max(c.page), 0)::int AS page_count,
                count(DISTINCT c.section_path)::int AS section_count
           FROM ${this.table('knowledge_documents')} d
           LEFT JOIN ${this.table('knowledge_chunks')} c ON c.document_id = d.id
          WHERE d.deleted_at IS NULL
          GROUP BY regexp_replace(d.name, '\\.[a-z0-9]+$', '')
          ORDER BY base_name`
      ),
      this.deps.pool.query(`SELECT count(*)::int AS c FROM ${this.table('knowledge_chunks')}`),
      this.deps.pool.query(
        `SELECT label FROM ${this.table('eval_index_versions')} WHERE is_current LIMIT 1`
      )
    ])
    const rows = (documents.rows as Row[]).map(
      (row): EvalDocumentRow => ({
        id: String(row.id),
        name: String(row.base_name),
        ext: row.ext === null ? null : String(row.ext),
        pageCount: num(row.page_count) > 0 ? num(row.page_count) : num(row.section_count),
        chunkCount: num(row.chunk_count),
        status: String(row.status),
        updatedAt: iso(row.updated_at)
      })
    )
    return {
      documents: rows,
      chunkCount: num((chunks.rows[0] as Row).c),
      indexLabel: index.rows.length === 0 ? null : String((index.rows[0] as Row).label),
      missingSourceCount: rows.filter((row) => row.ext === null).length
    }
  }

  async importCases(body: ImportEvalCasesBody): Promise<EvalDatasetVersionRow> {
    const label = await this.nextLabel('eval_dataset_versions')
    const id = randomUUID()
    const counts = {
      fact: body.cases.filter((item) => item.kind === 'fact').length,
      multi: body.cases.filter((item) => item.kind === 'multi').length,
      refusal: body.cases.filter((item) => item.kind === 'refusal').length
    }
    await this.deps.pool.query('BEGIN')
    await this.deps.pool.query(
      `UPDATE ${this.table('eval_dataset_versions')} SET is_current = false WHERE is_current`
    )
    await this.deps.pool.query(
      `INSERT INTO ${this.table('eval_dataset_versions')}
         (id, label, name, case_count, fact_count, multi_count, refusal_count,
          source, gold_fact_count, judge_method, is_current)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'manual import',0,'judge + fact 覆盖',true)`,
      [id, label, body.name, body.cases.length, counts.fact, counts.multi, counts.refusal]
    )
    for (const [index, item] of body.cases.entries()) {
      await this.deps.pool.query(
        `INSERT INTO ${this.table('eval_cases')}
           (id, dataset_version_id, case_key, question, kind, answer, score, passed, why, evidence, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)`,
        [randomUUID(), id, item.key, item.question, item.kind, item.answer, item.score,
          item.passed, item.why, JSON.stringify(item.evidence), index]
      )
    }
    await this.deps.pool.query('COMMIT')
    return (await this.datasets())[0]
  }

  private async setTaskStatus(
    id: string,
    status: EvalRunRow['status'],
    stage: string
  ): Promise<EvalRunRow> {
    const result = await this.deps.pool.query(
      `UPDATE ${this.table('eval_tasks')} SET status = $2, stage = $3 WHERE id = $1 RETURNING *`,
      [id, status, stage]
    )
    if (result.rows.length === 0) throw new EvalTaskNotFoundError()
    return toRunRow(result.rows[0] as Row)
  }

  private async nextLabel(table: string): Promise<string> {
    const result = await this.deps.pool.query(
      `SELECT max(CAST(substring(label from 2) AS integer)) AS n
         FROM ${this.table(table)} WHERE label LIKE 'v%'`
    )
    return `v${Number((result.rows[0] as Row).n ?? 0) + 1}`
  }

  private async currentDatasetLabel(): Promise<string> {
    const result = await this.deps.pool.query(
      `SELECT label FROM ${this.table('eval_dataset_versions')} WHERE is_current LIMIT 1`
    )
    return result.rows.length === 0 ? '' : String((result.rows[0] as Row).label)
  }

  private async casesForDataset(label: string): Promise<EvalCaseRow[]> {
    const result = await this.deps.pool.query(
      `SELECT c.* FROM ${this.table('eval_cases')} c
         JOIN ${this.table('eval_dataset_versions')} d ON d.id = c.dataset_version_id
        WHERE d.label = $1 ORDER BY c.sort_order`,
      [label]
    )
    return (result.rows as Row[]).map(toCaseRow)
  }

  private async failureRows(
    taskId: string
  ): Promise<Array<{ caseId: string; question: string; score: number | null; why: string }>> {
    const result = await this.deps.pool.query(
      `SELECT c.case_key, c.question, r.score, r.why
         FROM ${this.table('eval_case_runs')} r
         JOIN ${this.table('eval_cases')} c ON c.id = r.case_id
        WHERE r.task_id = $1 AND r.passed = false
        ORDER BY r.score ASC`,
      [taskId]
    )
    return (result.rows as Row[]).map((row) => ({
      caseId: String(row.case_key),
      question: String(row.question),
      score: nullableNum(row.score),
      why: String(row.why)
    }))
  }

  private async costDays(): Promise<EvalCostSummary['days']> {
    const result = await this.deps.pool.query(
      `SELECT day, cost_cny, complete FROM ${this.table('eval_cost_days')} ORDER BY day`
    )
    return (result.rows as Row[]).map(toCostDayRow)
  }

  private async costBreakdown(): Promise<EvalCostSummary['breakdown']> {
    const result = await this.deps.pool.query(
      `SELECT operation, month_cost_cny AS cost_cny
         FROM ${this.table('eval_price_versions')} WHERE is_current`
    )
    const rows = result.rows as Row[]
    const total = rows.reduce((sum, row) => sum + Number(row.cost_cny ?? 0), 0)
    return (['generation', 'judge', 'embedding', 'rerank'] as const).map((operation) => {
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

const EMPTY_METRICS = {
  recallK: null, ctxRecall: null, mrr: null, ctxPrec: null, ndcg: null,
  faith: null, ansRel: null, halluc: null, p95: null, costPerQ: null, fallback: null
}
