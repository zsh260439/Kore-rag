import type { EvalCaseDetail, EvalCaseRow, EvalReport } from '@kore/share-type'
import { num, nullableNum, toCaseRow, type Row } from './eval-mappers.js'
import { EvalRepo } from './eval-repo.js'
import { EvalVersionNotFoundError } from './eval-versions.js'
import { EvalTaskNotFoundError } from './eval-runs.js'

const METRIC_KINDS = [
  ['fact', '事实查找'],
  ['multi', '多跳 / 对比'],
  ['refusal', '拒答']
] as const

/** 报告与 Case 审查：分数分桶、题型分层、失分归因与单题详情。 */
export class EvalReports extends EvalRepo {
  async report(taskId: string): Promise<EvalReport> {
    const task = await this.pool.query(
      `SELECT * FROM ${this.table('eval_tasks')} WHERE id = $1`,
      [taskId]
    )
    if (task.rows.length === 0) throw new EvalTaskNotFoundError()
    const row = task.rows[0] as Row
    const cases = await this.casesForDataset(String(row.dataset_label))
    const scored = cases.filter((item) => item.score !== null)
    const buckets = [0, 0, 0, 0, 0]
    for (const item of scored) {
      buckets[Math.min(4, Math.max(0, Math.floor((item.score as number) / 0.2)))] += 1
    }
    const types = METRIC_KINDS.map(([kind, label]) => {
      const rows = cases.filter((item) => item.kind === kind)
      const graded = rows.filter((item) => item.score !== null)
      return {
        kind,
        label,
        count: rows.length,
        passed: rows.filter((item) => item.passed === true).length,
        averageScore:
          graded.length === 0
            ? null
            : graded.reduce((sum, item) => sum + (item.score as number), 0) / graded.length
      }
    })
    const failures = await this.failureRows(taskId)
    return {
      taskId,
      configLabel: String(row.config_label),
      indexLabel: String(row.index_label),
      datasetLabel: String(row.dataset_label),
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

  async caseDetail(caseKey: string): Promise<EvalCaseDetail> {
    const result = await this.pool.query(
      `SELECT c.*, d.label AS dataset_label
         FROM ${this.table('eval_cases')} c
         JOIN ${this.table('eval_dataset_versions')} d ON d.id = c.dataset_version_id
        WHERE c.case_key = $1
        ORDER BY d.created_at DESC LIMIT 1`,
      [caseKey]
    )
    if (result.rows.length === 0) throw new EvalVersionNotFoundError('Case 不存在')
    const row = result.rows[0] as Row
    const spans = await this.pool.query(
      `SELECT name, ms, note, input, output, tokens
         FROM ${this.table('eval_trace_spans')} WHERE case_key = $1 ORDER BY sort_order`,
      [caseKey]
    )
    const task = await this.pool.query(
      `SELECT task_id, run_id FROM ${this.table('eval_case_runs')}
        WHERE case_id = $1 ORDER BY task_id DESC LIMIT 1`,
      [String(row.id)]
    )
    const run = task.rows[0] as Row | undefined
    return {
      ...toCaseRow(row),
      answer: String(row.answer),
      why: String(row.why),
      datasetLabel: String(row.dataset_label),
      taskId: run === undefined ? '' : String(run.task_id),
      runId: run === undefined || run.run_id === null || run.run_id === '' ? null : String(run.run_id),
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

  private async currentDatasetLabel(): Promise<string> {
    const result = await this.pool.query(
      `SELECT label FROM ${this.table('eval_dataset_versions')} WHERE is_current LIMIT 1`
    )
    return result.rows.length === 0 ? '' : String((result.rows[0] as Row).label)
  }

  private async casesForDataset(label: string): Promise<EvalCaseRow[]> {
    const result = await this.pool.query(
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
    const result = await this.pool.query(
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
}
