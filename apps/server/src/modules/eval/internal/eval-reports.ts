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
    const cases = await this.runCases(taskId)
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
    const failures = cases
      .filter((item) => item.passed === false)
      .sort((left, right) => Number(left.score ?? 0) - Number(right.score ?? 0))
      .map((item) => ({
        caseId: String(item.case_key),
        question: String(item.question),
        score: nullableNum(item.score),
        why: String(item.why)
      }))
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

  async cases(passed?: boolean, taskId?: string): Promise<EvalCaseRow[]> {
    const rows =
      taskId === undefined
        ? await this.latestRunCases(await this.currentDatasetLabel())
        : await this.runCases(taskId)
    const mapped = rows.map(toCaseRow)
    return passed === undefined ? mapped : mapped.filter((row) => row.passed === passed)
  }

  async caseDetail(caseKey: string, taskId?: string): Promise<EvalCaseDetail> {
    const result = await this.pool.query(
      `SELECT c.*, d.label AS dataset_label, d.source AS dataset_source
         FROM ${this.table('eval_cases')} c
         JOIN ${this.table('eval_dataset_versions')} d ON d.id = c.dataset_version_id
        WHERE c.case_key = $1
        ORDER BY d.created_at DESC LIMIT 1`,
      [caseKey]
    )
    if (result.rows.length === 0) throw new EvalVersionNotFoundError('Case 不存在')
    const row = result.rows[0] as Row
    const task = await this.pool.query(
      `SELECT r.task_id, r.run_id, r.score, r.passed, r.why
         FROM ${this.table('eval_case_runs')} r
         JOIN ${this.table('eval_tasks')} t ON t.id = r.task_id
        WHERE r.case_id = $1 AND ($2::text IS NULL OR r.task_id = $2)
        ORDER BY t.started_at DESC, r.task_id DESC LIMIT 1`,
      [String(row.id), taskId ?? null]
    )
    const run = task.rows[0] as Row | undefined
    if (taskId !== undefined && run === undefined) {
      throw new EvalVersionNotFoundError('Case 不在该 run 中')
    }
    const spans = run === undefined
      ? { rows: [] as Row[] }
      : await this.pool.query(
        `SELECT name, ms, note, input, output, tokens
           FROM ${this.table('eval_trace_spans')}
          WHERE case_key = $1 AND task_id = $2 ORDER BY sort_order`,
        [caseKey, String(run.task_id)]
      )
    return {
      ...toCaseRow(row),
      score: run === undefined ? null : nullableNum(run.score),
      passed: run === undefined || run.passed === null ? null : run.passed === true,
      answer: String(row.answer),
      why: run === undefined ? '' : String(run.why),
      datasetLabel: String(row.dataset_label),
      answerKind: String(row.dataset_source).startsWith('docs/eval/frozen/')
        ? 'ground_truth'
        : 'answer',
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

  private async runCases(taskId: string): Promise<Row[]> {
    const result = await this.pool.query(
      `SELECT c.case_key, c.question, c.kind, r.score, r.passed, r.why
         FROM ${this.table('eval_case_runs')} r
         JOIN ${this.table('eval_cases')} c ON c.id = r.case_id
        WHERE r.task_id = $1 ORDER BY c.sort_order`,
      [taskId]
    )
    return (result.rows as Row[]).map((item) => ({
      ...item,
      score: nullableNum(item.score),
      passed: item.passed === null ? null : item.passed === true
    }))
  }

  private async latestRunCases(label: string): Promise<Row[]> {
    const result = await this.pool.query(
      `SELECT c.case_key, c.question, c.kind, r.score, r.passed
         FROM ${this.table('eval_cases')} c
         JOIN ${this.table('eval_dataset_versions')} d ON d.id = c.dataset_version_id
         LEFT JOIN ${this.table('eval_case_runs')} r
           ON r.case_id = c.id
          AND r.task_id = (
            SELECT t.id FROM ${this.table('eval_tasks')} t
             WHERE t.dataset_label = $1
               AND EXISTS (
                 SELECT 1 FROM ${this.table('eval_case_runs')} rr WHERE rr.task_id = t.id
               )
             ORDER BY t.started_at DESC LIMIT 1
          )
        WHERE d.label = $1
        ORDER BY c.sort_order`,
      [label]
    )
    return result.rows as Row[]
  }
}
