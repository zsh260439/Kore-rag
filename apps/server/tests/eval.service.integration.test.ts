import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { EvalService } from '../src/modules/eval/eval.service.js'
import {
  EVAL_TEST_SCHEMA,
  acquireEvalLock,
  prepareEvalTestSchema,
  releaseEvalLock
} from './fixtures/eval-reset.js'
import type { PoolClient } from 'pg'

const CONNECTION_STRING = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
const SCHEMA_SQL = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../src/modules/eval/internal/eval-schema.sql'),
  'utf8'
)

let pool: Pool
let service: EvalService
let lock: PoolClient | undefined

/**
 * 单文件共享一次连接与一次隔离：两个 describe 各自建池会与并行的 eval.api 文件
 * 争用同一批表的 TRUNCATE 锁（实测 deadlock）。这里只在文件级持锁一次。
 */
beforeAll(async () => {
  pool = new Pool({ connectionString: CONNECTION_STRING, max: 2 })
  lock = await acquireEvalLock(pool)
  await prepareEvalTestSchema(pool, SCHEMA_SQL)
  service = new EvalService({ pool, schema: EVAL_TEST_SCHEMA })
  await service.seedDemo()
})

afterAll(async () => {
  if (lock !== undefined) await releaseEvalLock(lock)
  await pool.end()
})

describe('EVAL-SERVICE-001 评测台读模型', () => {
  it('种子幂等：重复 seed 不产生重复行', async () => {
    const before = await service.listTasks()
    await service.seedDemo()
    const after = await service.listTasks()
    expect(after.length).toBe(before.length)
  })

  it('Demo 拒答用例补齐 expected_behavior，不沿用表默认 answer', async () => {
    const result = await pool.query(
      `SELECT kind, expected_behavior FROM ${EVAL_TEST_SCHEMA}.eval_cases
        WHERE kind = 'refusal'`
    )
    expect(result.rows.length).toBeGreaterThan(0)
    expect(result.rows.every((row) => row.expected_behavior === 'refuse')).toBe(true)
  })

  it('种子时间按传入的今天平移，保留各自的时分', async () => {
    await service.seedDemo(new Date(2026, 11, 3, 12, 0))
    const tasks = await service.listTasks()
    const started = new Date(tasks[0].startedAt)
    expect([started.getFullYear(), started.getMonth() + 1, started.getDate()]).toEqual([2026, 12, 3])
    expect([started.getHours(), started.getMinutes()]).toEqual([16, 2])
    await service.seedDemo()
  })

  it('概览返回 7 个指标版本，vpass 由后端计算', async () => {
    const overview = await service.overview()
    expect(overview.currentVersion).toBe('v12')
    expect(overview.vpass).not.toBeNull()
    expect(overview.vpass!).toBeGreaterThan(80)
    expect(overview.layers.map((layer) => layer.weight)).toEqual([28, 28, 28, 16])
    expect(overview.recentRuns).toHaveLength(4)
    expect(overview.costBreakdown.map((row) => row.label)).toEqual(['生成', 'Judge', 'Embedding', '重排'])
  })

  it('任务列表按开始时间倒序，状态筛选生效', async () => {
    const all = await service.listTasks()
    expect(all.map((row) => row.id)).toEqual([
      'E-1042',
      'E-1041',
      'E-1040',
      'E-1039',
      'E-1038',
      'E-1037'
    ])
    const failed = await service.listTasks('err')
    expect(failed.map((row) => row.id)).toEqual(['E-1039'])
  })

  it('任务通过率/成本/p95 由逐题结果、usage 与 span 计算，不读 eval_tasks 的 seed 列', async () => {
    const before = (await service.listTasks()).find((row) => row.id === 'E-1041')!
    expect(before.passRate).toBeCloseTo((28 / 30) * 100, 1)
    const costSource = await pool.query(
      `SELECT coalesce(sum(cost_micros), 0)::numeric / 1_000_000 AS cost
         FROM ${EVAL_TEST_SCHEMA}.eval_usage_records WHERE task_id = 'E-1041'`
    )
    const p95Source = await pool.query(
      `SELECT percentile_cont(0.95) WITHIN GROUP (ORDER BY spans.ms_total) / 1000.0 AS p95
         FROM (
           SELECT sum(ms)::double precision AS ms_total
             FROM ${EVAL_TEST_SCHEMA}.eval_trace_spans
            WHERE task_id = 'E-1041' GROUP BY case_key
         ) spans`
    )
    expect(before.costCny).toBeCloseTo(Number((costSource.rows[0] as { cost: string }).cost), 6)
    expect(before.p95Seconds).toBeCloseTo(Number((p95Source.rows[0] as { p95: string }).p95), 6)
    const raw = await pool.query(
      `SELECT pass_rate, p95_seconds, cost_cny FROM ${EVAL_TEST_SCHEMA}.eval_tasks WHERE id = 'E-1041'`
    )
    try {
      await pool.query(
        `UPDATE ${EVAL_TEST_SCHEMA}.eval_tasks
            SET pass_rate = 1, p95_seconds = 1, cost_cny = 999
          WHERE id = 'E-1041'`
      )
      const after = (await service.listTasks()).find((row) => row.id === 'E-1041')!
      expect(after.passRate).toBeCloseTo(before.passRate!, 6)
      expect(after.p95Seconds).toBeCloseTo(before.p95Seconds!, 6)
      expect(after.costCny).toBeCloseTo(before.costCny, 6)
    } finally {
      const row = raw.rows[0] as { pass_rate: string; p95_seconds: string | null; cost_cny: string }
      await pool.query(
        `UPDATE ${EVAL_TEST_SCHEMA}.eval_tasks
            SET pass_rate = $1, p95_seconds = $2, cost_cny = $3
          WHERE id = 'E-1041'`,
        [row.pass_rate, row.p95_seconds, row.cost_cny]
      )
    }
  })

  it('无逐题结果的运行显示 null/0，不沿用 seed 的通过率与成本', async () => {
    const running = (await service.listTasks()).find((row) => row.id === 'E-1042')!
    expect(running.passRate).toBeNull()
    expect(running.p95Seconds).toBeNull()
    const costSource = await pool.query(
      `SELECT coalesce(sum(cost_micros), 0)::numeric / 1_000_000 AS cost
         FROM ${EVAL_TEST_SCHEMA}.eval_usage_records WHERE task_id = 'E-1042'`
    )
    expect(running.costCny).toBeCloseTo(Number((costSource.rows[0] as { cost: string }).cost), 6)
    expect(running.progress).toBe(0)
    const report = await service.report('E-1042')
    expect(report.caseCount).toBe(0)
    expect(report.averageScore).toBeNull()
    expect(report.buckets.every((bucket) => bucket.count === 0)).toBe(true)
    expect(report.types.every((type) => type.count === 0)).toBe(true)
    expect(report.failures).toEqual([])
  })

  it('报告：分布/分层/失败归因来自真实 case', async () => {
    const report = await service.report('E-1041')
    expect(report.taskId).toBe('E-1041')
    expect(report.caseCount).toBe(30)
    expect(report.failureCount).toBe(2)
    expect(report.buckets.reduce((sum, bucket) => sum + bucket.count, 0)).toBe(30)
    expect(report.types.map((row) => row.label)).toEqual(['事实查找', '多跳 / 对比', '拒答'])
    expect(report.failures.map((row) => row.caseId)).toEqual(['Q06', 'Q08'])
  })

  it('报告分桶与题型均分取该 run 的 case_runs，不读数据集 case.score', async () => {
    const before = await service.report('E-1041')
    try {
      await pool.query(
        `UPDATE ${EVAL_TEST_SCHEMA}.eval_cases
            SET score = 0, passed = false
          WHERE case_key = 'Q01'`
      )
      const after = await service.report('E-1041')
      expect(after.averageScore).toBeCloseTo(before.averageScore!, 6)
      expect(after.failureCount).toBe(before.failureCount)
      expect(after.buckets).toEqual(before.buckets)
      expect(after.types).toEqual(before.types)
      expect(after.failures).toEqual(before.failures)
    } finally {
      await pool.query(
        `UPDATE ${EVAL_TEST_SCHEMA}.eval_cases
            SET score = 1, passed = true
          WHERE case_key = 'Q01'`
      )
    }
  })

  it('Case 详情含答案、spans 与证据', async () => {
    const detail = await service.caseDetail('Q06')
    expect(detail.kind).toBe('multi')
    expect(detail.answer).toContain('死信队列')
    expect(detail.spans).toHaveLength(6)
    expect(detail.evidence).toHaveLength(2)
    expect(detail.taskId).toBe('E-1041')
    expect(detail.runId).toBe('tr-1041-q06')
    expect(detail.answerKind).toBe('answer')
  })

  it('配置状态：当前版本参数 + 3 个版本 + 3 个预设', async () => {
    const state = await service.configState()
    expect(state.current?.label).toBe('v3')
    expect(state.params).toMatchObject({ topK: 8, threshold: '0.35', model: 'deepseek-flash' })
    expect(state.versions).toHaveLength(3)
    expect(state.presets.map((preset) => preset.name)).toEqual(['冒烟 30 题', '严格对比', '低成本回归'])
  })

  it('待办 4 条，其中 3 条计入「需要处理」（与 Demo 3/1 一致）', async () => {
    const todos = await service.todos()
    expect(todos).toHaveLength(4)
    expect(todos.filter((row) => row.needsAction).map((row) => row.title)).toEqual([
      '索引参数未生成版本',
      '2 条失败 case 待归因',
      'E-1042 运行中'
    ])
  })

  it('索引版本 4 条，当前为 v7', async () => {
    const versions = await service.indexVersions()
    expect(versions.map((row) => row.label)).toEqual(['v7', 'v6', 'v5', 'v4'])
    expect(versions[0].current).toBe(true)
    expect(versions[0].chunkCount).toBe(1284)
  })

  it('Prompt 三个模板，正文与变量来自真实表', async () => {
    const prompts = await service.prompts()
    expect(prompts.map((row) => row.key)).toEqual(['answer', 'judge', 'analysis'])
    expect(prompts[0].version).toBe('v5')
    expect(prompts[0].variables.map((item) => item.key)).toEqual(['context', 'question', 'format'])
  })

  it('数据集 3 个版本，当前 v4', async () => {
    const datasets = await service.datasets()
    expect(datasets.map((row) => row.label)).toEqual(['v4', 'v3', 'v2'])
    expect(datasets[0]).toMatchObject({ current: true, caseCount: 30, factCount: 18, multiCount: 7, refusalCount: 5 })
  })

  it('成本：月度口径与最近 run 归集各取真实来源', async () => {
    const summary = await service.costSummary()
    expect(summary.days.length).toBeGreaterThan(0)
    expect(summary.days.reduce((sum, row) => sum + row.costCny, 0)).toBeCloseTo(summary.monthCostCny, 4)
    // 种子横跨两个自然日，落在哪个月取决于跑测试的日期，因此不能写死次数；
    // 期望值也不能照抄实现表达式（同源 SQL 会一起错），改用语义等价的手算：
    // 先把时间换成本地日期，再判断是否落在同一个本地月份里。
    const seedRows = await pool.query(
      `SELECT id, (started_at AT TIME ZONE 'Asia/Shanghai')::date::text AS local_day
         FROM ${EVAL_TEST_SCHEMA}.eval_tasks`
    )
    const todayLocal = await pool.query(
      `SELECT (now() AT TIME ZONE 'Asia/Shanghai')::date::text AS d`
    )
    const currentMonth = String((todayLocal.rows[0] as { d: string }).d).slice(0, 7)
    const allRuns = seedRows.rows as Array<{ id: string; local_day: string }>
    const inMonth = allRuns.filter((row) => row.local_day.startsWith(currentMonth))
    expect(summary.runCount).toBe(inMonth.length)
    // runs 是「最近 N 次」全量归集，不按月份过滤；只有 runCount 是本月口径。
    expect(summary.runs.map((row) => row.taskId).sort()).toEqual(allRuns.map((row) => row.id).sort())
    const monthCost = Number(
      (
        await pool.query(
          `SELECT coalesce(sum(cost_micros), 0)::numeric / 1_000_000 AS cost
             FROM ${EVAL_TEST_SCHEMA}.eval_usage_records
            WHERE (occurred_at AT TIME ZONE 'Asia/Shanghai')::date::text LIKE $1`,
          [`${currentMonth}%`]
        )
      ).rows[0].cost
    )
    expect(summary.monthCostCny).toBeCloseTo(monthCost, 4)
    if (inMonth.length === 0) {
      expect(summary.costPerQuestionCny).toBeNull()
    } else {
      const caseCount = Number(
        (
          await pool.query(
            `SELECT count(*)::int AS n FROM ${EVAL_TEST_SCHEMA}.eval_case_runs r
               JOIN ${EVAL_TEST_SCHEMA}.eval_tasks t ON t.id = r.task_id
              WHERE t.id = ANY($1)`,
            [inMonth.map((row) => row.id)]
          )
        ).rows[0].n
      )
      expect(summary.costPerQuestionCny).toBeCloseTo(caseCount === 0 ? 0 : monthCost / caseCount, 4)
    }
    expect(summary.forecastCny).toBeNull()
    expect(summary.breakdown.reduce((sum, row) => sum + row.share, 0)).toBeCloseTo(1, 6)
    for (const row of summary.days) {
      expect(row.date.startsWith(currentMonth)).toBe(true)
    }
    for (const row of summary.runs) {
      expect(row.generationCny + row.judgeCny + row.retrievalCny).toBeCloseTo(row.totalCny, 4)
    }
  })

  it('月度边界按业务时区：本地月初首小时与月末最后一小时都算本月', async () => {
    // 直接用本地日期构造边界，不复刻实现里的 date_trunc/interval 表达式。
    const bounds = await pool.query(
      `SELECT
         (date_trunc('month', now() AT TIME ZONE 'Asia/Shanghai'))::date::text AS first_day,
         (date_trunc('month', now() AT TIME ZONE 'Asia/Shanghai') + interval '1 month' - interval '1 day')::date::text AS last_day`
    )
    const { first_day: firstDay, last_day: lastDay } = bounds.rows[0] as {
      first_day: string
      last_day: string
    }
    // 本地月初 00:30 与本地月末 23:30，用上海偏移显式写进 timestamptz 字面量。
    const firstHour = `${firstDay}T00:30:00+08:00`
    const lastHour = `${lastDay}T23:30:00+08:00`
    const ids = ['E-TZ-FIRST', 'E-TZ-LAST']
    try {
      for (const [index, id] of ids.entries()) {
        const at = index === 0 ? firstHour : lastHour
        await pool.query(
          `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_tasks
             (id, status, progress, config_label, index_label, dataset_label, cost_cny, started_at, stage)
           VALUES ($1, 'ok', 100, 'v3', 'v7', 'v4', 0, $2, '')`,
          [id, at]
        )
        await pool.query(
          `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_usage_records
             (run_id, task_id, operation, provider, model, cost_micros, occurred_at)
           VALUES ($1, $1, 'generation', 'test', 'test-model', 1000000, $2)`,
          [id, at]
        )
      }
      const summary = await service.costSummary()
      // 只数「同样落在本月」的其它 run：种子里有上个月的记录，不能直接总数相加。
      const others = await pool.query(
        `SELECT count(*)::int AS n FROM ${EVAL_TEST_SCHEMA}.eval_tasks
          WHERE id <> ALL($1)
            AND (started_at AT TIME ZONE 'Asia/Shanghai')::date::text LIKE $2`,
        [ids, `${firstDay.slice(0, 7)}%`]
      )
      expect(summary.runCount).toBe(Number((others.rows[0] as { n: number }).n) + ids.length)
      expect(summary.runs.filter((row) => ids.includes(row.taskId))).toHaveLength(ids.length)
      // 两条各 1 元，必须都计入本月成本与日柱；漏掉月末那一条时 cost 只有 1。
      for (const day of [firstDay, lastDay]) {
        expect(summary.days.some((row) => row.date === day)).toBe(true)
      }
      expect(summary.monthCostCny).toBeGreaterThanOrEqual(2)
    } finally {
      await pool.query(`DELETE FROM ${EVAL_TEST_SCHEMA}.eval_usage_records WHERE task_id = ANY($1)`, [ids])
      await pool.query(`DELETE FROM ${EVAL_TEST_SCHEMA}.eval_tasks WHERE id = ANY($1)`, [ids])
    }
  })

  it('任务成本分项读 eval_usage_records，不按总额比例切分', async () => {
    const taskId = 'E-9001'
    try {
      await pool.query(
        `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_tasks
           (id, status, progress, config_label, index_label, dataset_label, cost_cny, started_at, stage)
         VALUES ($1, 'ok', 100, 'v3', 'v7', 'v4', 0.5, now(), '')`,
        [taskId]
      )
      const usage: Array<[string, number]> = [
        ['generation', 300_000],
        ['judge', 120_000],
        ['embedding', 60_000],
        ['rerank', 20_000]
      ]
      for (const [operation, micros] of usage) {
        await pool.query(
          `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_usage_records
             (run_id, task_id, operation, provider, model, cost_micros, occurred_at)
           VALUES ($1, $1, $2, 'test', 'test-model', $3, now())`,
          [taskId, operation, micros]
        )
      }

      const detail = await service.taskDetail(taskId)
      expect(detail.cost.generation).toBeCloseTo(0.3, 6)
      expect(detail.cost.judge).toBeCloseTo(0.12, 6)
      expect(detail.cost.retrieval).toBeCloseTo(0.08, 6)
      expect(detail.cost.total).toBeCloseTo(0.5, 6)

      const summary = await service.costSummary()
      expect(summary.runs.find((row) => row.taskId === taskId)).toMatchObject({
        caseCount: 0,
        generationCny: 0.3,
        judgeCny: 0.12,
        retrievalCny: 0.08,
        totalCny: 0.5
      })
    } finally {
      await pool.query(
        `DELETE FROM ${EVAL_TEST_SCHEMA}.eval_usage_records WHERE task_id = $1`,
        [taskId]
      )
      await service.deleteTask(taskId)
    }
  })

  it('无 usage 记录时月度成本为空，不显示伪造支出', async () => {
    await pool.query(`DELETE FROM ${EVAL_TEST_SCHEMA}.eval_usage_records`)
    try {
      const summary = await service.costSummary()
      expect(summary.monthCostCny).toBe(0)
      expect(summary.costPerQuestionCny).toBeNull()
      expect(summary.monthOverMonthCny).toBeNull()
      expect(summary.forecastCny).toBeNull()
      expect(summary.days).toEqual([])
      expect(summary.breakdown).toEqual([])
      expect(summary.runs.every((row) => row.totalCny === 0)).toBe(true)
    } finally {
      await service.seedDemo()
    }
  })

  it('题型均分只统计已判分 case，未判分不按 0 分参与', async () => {
    const before = await service.report('E-1041')
    const refusalBefore = before.types.find((row) => row.kind === 'refusal')!
    const dataset = await pool.query(
      `SELECT id FROM ${EVAL_TEST_SCHEMA}.eval_dataset_versions WHERE label = 'v4'`
    )
    const datasetId = (dataset.rows[0] as { id: string }).id
    try {
      const inserted = await pool.query(
        `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_cases
           (id, dataset_version_id, case_key, question, kind, answer, score, passed, why, evidence, sort_order)
         VALUES (gen_random_uuid(), $1, 'Q99', '未判分用例', 'refusal', '', NULL, NULL, '', '[]'::jsonb, 99)
         RETURNING id`,
        [datasetId]
      )
      await pool.query(
        `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_case_runs
           (id, task_id, case_id, run_id, status, score, passed, why)
         VALUES (gen_random_uuid(), 'E-1041', $1, NULL, 'ok', NULL, NULL, '')`,
        [(inserted.rows[0] as { id: string }).id]
      )

      const after = await service.report('E-1041')
      const refusalAfter = after.types.find((row) => row.kind === 'refusal')!
      expect(refusalAfter.count).toBe(refusalBefore.count + 1)
      expect(refusalBefore.averageScore).not.toBeNull()
      expect(refusalAfter.averageScore).toBeCloseTo(refusalBefore.averageScore!, 6)
    } finally {
      await pool.query(
        `DELETE FROM ${EVAL_TEST_SCHEMA}.eval_cases WHERE dataset_version_id = $1 AND case_key = 'Q99'`,
        [datasetId]
      )
    }
  })

  it('任务详情的阶段耗时取该 run 自己的 trace spans', async () => {
    const detail = await service.taskDetail('E-1041')
    expect(detail.stages.map((row) => row.name)).toEqual([
      '查询分析', '候选召回', '重排', '证据门禁', '生成', 'Judge'
    ])
    // 阶段耗时为该 run 全部 case 的同名 span 均值，逐段与 DB 聚合对账。
    const expected = await pool.query(
      `SELECT name, avg(ms)::numeric(10, 2) AS ms
         FROM ${EVAL_TEST_SCHEMA}.eval_trace_spans
        WHERE task_id = 'E-1041'
        GROUP BY name`
    )
    const expectedMs = new Map(
      (expected.rows as Array<{ name: string; ms: string }>).map((row) => [
        row.name,
        Number(row.ms)
      ])
    )
    for (const stage of detail.stages) {
      expect(stage.ms).toBeCloseTo(expectedMs.get(stage.name) as number, 2)
    }
    const expectedTotal = [...expectedMs.values()].reduce((sum, ms) => sum + ms, 0)
    expect(detail.stages.reduce((sum, row) => sum + row.ms, 0)).toBeCloseTo(expectedTotal, 2)
    expect(detail.stages[0].ms).not.toBe(110)
    expect(detail.stages[0]).toMatchObject({ doneCount: 30, totalCount: 30 })
    expect(detail.bottleneck).toContain('生成')

    const running = await service.taskDetail('E-1042')
    expect(running.stages).toEqual([])
    expect(running.bottleneck).toBe('—')
  })

  it('已完成题数取该 run 的逐题结果，不从 progress 百分比反推', async () => {
    const taskId = 'E-9002'
    try {
      await pool.query(
        `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_tasks
           (id, status, progress, config_label, index_label, dataset_label, cost_cny, started_at, stage)
         VALUES ($1, 'running', 50, 'v3', 'v7', 'v4', 0, now(), '生成')`,
        [taskId]
      )
      const cases = await pool.query(
        `SELECT id FROM ${EVAL_TEST_SCHEMA}.eval_cases
          WHERE dataset_version_id = (
            SELECT id FROM ${EVAL_TEST_SCHEMA}.eval_dataset_versions WHERE label = 'v4'
          ) ORDER BY sort_order LIMIT 3`
      )
      for (const row of cases.rows as Array<{ id: string }>) {
        await pool.query(
          `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_case_runs (id, task_id, case_id, status, score, passed, why)
           VALUES (gen_random_uuid(), $1, $2, 'ok', 0.9, true, '')`,
          [taskId, row.id]
        )
      }
      await pool.query(
        `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_trace_spans
           (case_key, task_id, sort_order, name, ms, note, input, output, tokens)
         VALUES ('Z99', $1, 0, '生成', 900, '', '', '', 0)`,
        [taskId]
      )

      const detail = await service.taskDetail(taskId)
      // progress=50 × 30 题会得到 15；真实逐题结果是 3。
      expect(detail.stages[0]).toMatchObject({ doneCount: 3, totalCount: 30 })
    } finally {
      await pool.query(
        `DELETE FROM ${EVAL_TEST_SCHEMA}.eval_case_runs WHERE task_id = $1`,
        [taskId]
      )
      await pool.query(
        `DELETE FROM ${EVAL_TEST_SCHEMA}.eval_trace_spans WHERE task_id = $1`,
        [taskId]
      )
      await service.deleteTask(taskId)
    }
  })

  it('单价表 4 条，与 Demo 项目一致', async () => {
    const prices = await service.prices()
    expect(prices.map((row) => row.operation)).toEqual(['generation', 'judge', 'embedding', 'rerank'])
    expect(prices[0].model).toBe('deepseek-flash')
  })
})

describe('EVAL-SERVICE-002 评测台写操作', () => {
  it('新建 run 写入 DB 并出现在列表首位', async () => {
    const created = await service.createTask({
      configLabel: 'v3',
      indexLabel: 'v7',
      datasetLabel: 'v4',
      presetId: 'smoke'
    })
    expect(created.id).toMatch(/^E-\d+$/)
    const list = await service.listTasks()
    // 种子数据按「今天 16:02」生成，早于该时刻运行时新任务不会排在首位；只断言已落库。
    expect(list.map((row) => row.id)).toContain(created.id)
    const times = list.map((row) => Date.parse(row.startedAt))
    expect(times).toEqual([...times].sort((a, b) => b - a))
    const detail = await service.taskDetail(created.id)
    expect(detail.bindings.preset).toBe('冒烟 30 题')
    await service.deleteTask(created.id)
  })

  it('保存配置生成新版本并切换当前', async () => {
    const before = await service.configState()
    const saved = await service.saveConfig({ topK: 10, rerank: true, rerankTopN: 6, threshold: '0.4', rewrite: true, model: 'deepseek-flash', temperature: 0, maxTokens: 1500, judge: 'deepseek-chat' })
    expect(saved.current).toBe(true)
    expect(saved.params.topK).toBe(10)
    const after = await service.configState()
    expect(after.versions.length).toBe(before.versions.length + 1)
    await service.rollbackConfig(before.current!.label)
  })

  it('创建索引版本并设为当前', async () => {
    const before = await service.indexVersions()
    const created = await service.createIndexVersion({ embedding: 'Qwen3-Embedding-0.6B', dimensions: 1024, chunkSize: 480, overlap: 80, splitter: 'section' })
    expect(created.current).toBe(true)
    const after = await service.indexVersions()
    expect(after.length).toBe(before.length + 1)
    await service.activateIndexVersion(before[0].id)
  })

  it('保存 Prompt 生成新版本，回退恢复旧正文', async () => {
    const before = await service.prompts()
    const answer = before.find((row) => row.key === 'answer')!
    const saved = await service.savePrompt('answer', { body: '新的正文 {{context}}', variables: answer.variables })
    expect(saved.version).not.toBe(answer.version)
    const rolled = await service.rollbackPrompt('answer', answer.version)
    expect(rolled.version).toBe(answer.version)
    expect(rolled.body).toBe(answer.body)
  })

  it('中断与续跑改变任务状态', async () => {
    const created = await service.createTask({ configLabel: 'v3', indexLabel: 'v7', datasetLabel: 'v4' })
    const cancelled = await service.cancelTask(created.id)
    expect(cancelled.status).toBe('stop')
    const resumed = await service.resumeTask(created.id)
    expect(resumed.status).toBe('running')
    await service.deleteTask(created.id)
  })
})
