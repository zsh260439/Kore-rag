import { createHash } from 'node:crypto'
import type { Pool } from 'pg'
import {
  SEED_ACTIVITIES,
  SEED_CASES,
  SEED_CONFIG_VERSIONS,
  SEED_COST_DAYS,
  SEED_DATASETS,
  SEED_INDEX_VERSIONS,
  SEED_METRIC_VERSIONS,
  SEED_PRESETS,
  SEED_PRICES,
  SEED_PROMPTS,
  SEED_RUNS,
  SEED_SPANS,
  SEED_TODOS,
  SEED_TRACES
} from './eval-seed.js'

/** 种子行 ID 由业务键派生，重复 seed 命中同一 uuid，保证幂等。 */
function idOf(namespace: string, key: string): string {
  const hex = createHash('sha1').update(`${namespace}:${key}`).digest('hex')
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

/** Demo 种子以 2026-11-19 为「今天」编写；写入时整体平移到调用方给定的今天，保留各自的时钟。 */
const SEED_TODAY = '2026-11-19'

function shiftDate(value: string, dayOffset: number): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + dayOffset)
  return `${date.toISOString().slice(0, 10)}${value.slice(10)}`
}

export async function seedDemoData(pool: Pool, schema: string, today = new Date()): Promise<void> {
  const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const dayOffset = Math.round(
    (Date.parse(`${localToday}T00:00:00Z`) - Date.parse(`${SEED_TODAY}T00:00:00Z`)) / 86_400_000
  )
  const at = (value: string) => shiftDate(value, dayOffset)
  const t = (name: string) => `${schema}.${name}`
  await pool.query('BEGIN')
  try {
    for (const row of SEED_METRIC_VERSIONS) {
      await pool.query(
        `INSERT INTO ${t('eval_metric_versions')}
           (id, sha, kind, case_count, tokens_label, cost_cny, duration_ms, metrics, opt, files, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)
         ON CONFLICT (id) DO UPDATE SET
           sha = EXCLUDED.sha, kind = EXCLUDED.kind, case_count = EXCLUDED.case_count,
           tokens_label = EXCLUDED.tokens_label, cost_cny = EXCLUDED.cost_cny,
           duration_ms = EXCLUDED.duration_ms, metrics = EXCLUDED.metrics,
           opt = EXCLUDED.opt, files = EXCLUDED.files, created_at = EXCLUDED.created_at`,
        [row.id, row.sha, row.kind, row.caseCount, row.tokensLabel, row.costCny,
          row.durationMs, JSON.stringify(row.metrics), row.opt, row.files, at(row.createdAt)]
      )
    }

    for (const row of SEED_CONFIG_VERSIONS) {
      await pool.query(
        `INSERT INTO ${t('eval_config_versions')} (id, label, note, params, created_by, is_current, created_at)
         VALUES ($1,$2,$3,$4::jsonb,$5,false,$6)
         ON CONFLICT (label) DO UPDATE SET note = EXCLUDED.note, params = EXCLUDED.params,
           created_by = EXCLUDED.created_by, created_at = EXCLUDED.created_at`,
        [idOf('cfg', row.label), row.label, row.note, JSON.stringify(paramsOf(row.label)), row.createdBy, at(row.createdAt)]
      )
    }
    await pool.query(`UPDATE ${t('eval_config_versions')} SET is_current = false WHERE is_current`)
    await pool.query(
      `UPDATE ${t('eval_config_versions')} SET is_current = true WHERE label = $1`,
      [SEED_CONFIG_VERSIONS.find((row) => row.current)!.label]
    )

    for (const row of SEED_INDEX_VERSIONS) {
      await pool.query(
        `INSERT INTO ${t('eval_index_versions')}
           (id, label, embedding, dimensions, chunk_size, overlap, splitter, document_count,
            chunk_count, storage_bytes, status, is_current, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,'section',$7,$8,$9,$10,false,$11)
         ON CONFLICT (label) DO UPDATE SET embedding = EXCLUDED.embedding,
           dimensions = EXCLUDED.dimensions, chunk_size = EXCLUDED.chunk_size,
           overlap = EXCLUDED.overlap, document_count = EXCLUDED.document_count,
           chunk_count = EXCLUDED.chunk_count, storage_bytes = EXCLUDED.storage_bytes,
           status = EXCLUDED.status, created_at = EXCLUDED.created_at`,
        [idOf('idx', row.label), row.label, row.embedding, row.dimensions, row.chunkSize,
          row.overlap, row.documentCount, row.chunkCount, row.storageBytes, row.status, at(row.createdAt)]
      )
    }
    await pool.query(`UPDATE ${t('eval_index_versions')} SET is_current = false WHERE is_current`)
    await pool.query(
      `UPDATE ${t('eval_index_versions')} SET is_current = true WHERE label = $1`,
      [SEED_INDEX_VERSIONS.find((row) => row.current)!.label]
    )

    for (const row of SEED_PRESETS) {
      await pool.query(
        `INSERT INTO ${t('eval_presets')}
           (id, name, model, judge, temperature, max_tokens, note, last_used_at, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, model = EXCLUDED.model,
           judge = EXCLUDED.judge, temperature = EXCLUDED.temperature,
           max_tokens = EXCLUDED.max_tokens, note = EXCLUDED.note,
           last_used_at = EXCLUDED.last_used_at, sort_order = EXCLUDED.sort_order`,
        [row.id, row.name, row.model, row.judge, row.temperature, row.maxTokens,
          row.note, at(row.lastUsedAt), row.sortOrder]
      )
    }

    for (const row of SEED_DATASETS) {
      await pool.query(
        `INSERT INTO ${t('eval_dataset_versions')}
           (id, label, name, case_count, fact_count, multi_count, refusal_count, source,
            gold_fact_count, judge_method, is_current, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false,$11)
         ON CONFLICT (label) DO UPDATE SET name = EXCLUDED.name,
           case_count = EXCLUDED.case_count, fact_count = EXCLUDED.fact_count,
           multi_count = EXCLUDED.multi_count, refusal_count = EXCLUDED.refusal_count,
           source = EXCLUDED.source, gold_fact_count = EXCLUDED.gold_fact_count,
           judge_method = EXCLUDED.judge_method, created_at = EXCLUDED.created_at`,
        [idOf('ds', row.label), row.label, row.name, row.caseCount, row.factCount,
          row.multiCount, row.refusalCount, row.source, row.goldFactCount,
          row.judgeMethod, at(row.createdAt)]
      )
    }
    await pool.query(`UPDATE ${t('eval_dataset_versions')} SET is_current = false WHERE is_current`)
    await pool.query(
      `UPDATE ${t('eval_dataset_versions')} SET is_current = true WHERE label = $1`,
      [SEED_DATASETS.find((row) => row.current)!.label]
    )

    const currentDatasetId = idOf('ds', SEED_DATASETS.find((row) => row.current)!.label)
    for (const row of SEED_CASES) {
      await pool.query(
        `INSERT INTO ${t('eval_cases')}
           (id, dataset_version_id, case_key, question, kind, answer, score, passed, why,
            spans, evidence, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'[]'::jsonb,$10::jsonb,$11)
         ON CONFLICT (dataset_version_id, case_key) DO UPDATE SET question = EXCLUDED.question,
           kind = EXCLUDED.kind, answer = EXCLUDED.answer, score = EXCLUDED.score,
           passed = EXCLUDED.passed, why = EXCLUDED.why, evidence = EXCLUDED.evidence,
           sort_order = EXCLUDED.sort_order`,
        [idOf('case', row.key), currentDatasetId, row.key, row.question, row.kind,
          row.answer, row.score, row.passed, row.why, JSON.stringify(row.evidence), row.sortOrder]
      )
    }

    for (const row of SEED_PROMPTS) {
      await pool.query(
        `INSERT INTO ${t('eval_prompt_templates')} (key, name, note, body, vars, current_label, sort_order)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)
         ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, note = EXCLUDED.note,
           body = EXCLUDED.body, vars = EXCLUDED.vars, current_label = EXCLUDED.current_label,
           sort_order = EXCLUDED.sort_order`,
        [row.key, row.name, row.note, row.body, JSON.stringify(row.variables), row.version, row.sortOrder]
      )
      for (const history of row.history) {
        await pool.query(
          `INSERT INTO ${t('eval_prompt_versions')} (id, template_key, label, body, created_at)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (template_key, label) DO UPDATE SET created_at = EXCLUDED.created_at`,
          [idOf('pv', `${row.key}:${history.label}`), row.key, history.label, row.body, at(history.createdAt)]
        )
      }
    }

    for (const row of SEED_RUNS) {
      await pool.query(
        `INSERT INTO ${t('eval_tasks')}
           (id, status, progress, config_label, index_label, dataset_label, pass_rate,
            p95_seconds, cost_cny, started_at, stage)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, progress = EXCLUDED.progress,
           config_label = EXCLUDED.config_label, index_label = EXCLUDED.index_label,
           dataset_label = EXCLUDED.dataset_label, pass_rate = EXCLUDED.pass_rate,
           p95_seconds = EXCLUDED.p95_seconds, cost_cny = EXCLUDED.cost_cny,
           started_at = EXCLUDED.started_at, stage = EXCLUDED.stage`,
        [row.id, row.status, row.progress, row.configLabel, row.indexLabel, row.datasetLabel,
          row.passRate, row.p95Seconds, row.costCny, at(row.startedAt), row.stage]
      )
    }

    for (const row of SEED_CASES) {
      await pool.query(
        `INSERT INTO ${t('eval_case_runs')} (id, task_id, case_id, status, score, passed, why)
         VALUES ($1,'E-1041',$2,$3,$4,$5,$6)
         ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, score = EXCLUDED.score,
           passed = EXCLUDED.passed, why = EXCLUDED.why`,
        [idOf('cr', row.key), idOf('case', row.key), row.passed ? 'ok' : 'err',
          row.score, row.passed, row.why]
      )
    }

    await pool.query(`DELETE FROM ${t('eval_trace_spans')} WHERE case_key <> ''`)
    for (const row of SEED_CASES) {
      const trace = SEED_TRACES.find((item) => item.caseKey === row.key)
      const spans = trace === undefined ? SEED_SPANS : trace.spans
      for (const [index, span] of spans.entries()) {
        await pool.query(
          `INSERT INTO ${t('eval_trace_spans')}
             (case_key, task_id, sort_order, name, ms, note, input, output, tokens)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (case_key, sort_order) DO UPDATE SET name = EXCLUDED.name,
             ms = EXCLUDED.ms, note = EXCLUDED.note, input = EXCLUDED.input,
             output = EXCLUDED.output, tokens = EXCLUDED.tokens`,
          [row.key, 'E-1041', index, span.name, span.ms, span.note, span.input, span.output, span.tokens]
        )
      }
    }

    await pool.query(`DELETE FROM ${t('eval_usage_records')} WHERE seed_key <> ''`)
    for (const row of SEED_RUNS) {
      const parts: Array<[string, number, string]> = [
        ['generation', row.costCny * 0.72, 'deepseek-flash'],
        ['judge', row.costCny * 0.18, 'deepseek-chat'],
        ['embedding', row.costCny * 0.08, 'Qwen3-Embedding-0.6B'],
        ['rerank', row.costCny * 0.02, 'Qwen3-Reranker-4B']
      ]
      for (const [operation, cost, model] of parts) {
        await pool.query(
          `INSERT INTO ${t('eval_usage_records')}
             (seed_key, run_id, task_id, operation, provider, model, cost_micros, occurred_at)
           VALUES ($1,$2,$2,$3,'seed',$4,$5,$6)`,
          [`${row.id}:${operation}`, row.id, operation, model, Math.round(cost * 1_000_000), at(row.startedAt)]
        )
      }
    }

    for (const row of SEED_PRICES) {
      await pool.query(
        `INSERT INTO ${t('eval_price_versions')}
           (id, operation, provider, model, unit_price_cny, unit_label, month_usage_label,
            month_cost_cny, is_current)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,false)
         ON CONFLICT (id) DO UPDATE SET provider = EXCLUDED.provider, model = EXCLUDED.model,
           unit_price_cny = EXCLUDED.unit_price_cny, unit_label = EXCLUDED.unit_label,
           month_usage_label = EXCLUDED.month_usage_label, month_cost_cny = EXCLUDED.month_cost_cny`,
        [idOf('price', row.operation), row.operation, row.provider, row.model,
          row.unitPriceCny, row.unitLabel, row.monthUsageLabel, row.monthCostCny]
      )
    }
    await pool.query(`UPDATE ${t('eval_price_versions')} SET is_current = false WHERE is_current`)
    await pool.query(`UPDATE ${t('eval_price_versions')} SET is_current = true`)

    // 成本页页头的「评测 run 14 / 单题均价 0.014 / 较上月 −22.1 / 预测月末 ¥182」
    // 是 Demo 的月度口径，与「按 run 归集」的最近 6 条不是同一数据源，落表由服务端下发。
    await pool.query(
      `INSERT INTO ${t('eval_cost_months')}
         (month, run_count, cost_per_question_cny, month_over_month_cny, forecast_cny, updated_at)
       VALUES ('2026-11', 14, 0.014, -22.1, 182, now())
       ON CONFLICT (month) DO UPDATE SET
         run_count = EXCLUDED.run_count,
         cost_per_question_cny = EXCLUDED.cost_per_question_cny,
         month_over_month_cny = EXCLUDED.month_over_month_cny,
         forecast_cny = EXCLUDED.forecast_cny`
    )

    for (const row of SEED_ACTIVITIES) {
      await pool.query(
        `INSERT INTO ${t('eval_activity_events')} (seed_key, occurred_at, message, kind)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (seed_key) WHERE seed_key <> '' DO UPDATE SET
           occurred_at = EXCLUDED.occurred_at, message = EXCLUDED.message, kind = EXCLUDED.kind`,
        [row.seedKey, at(row.occurredAt), row.message, row.kind]
      )
    }

    for (const row of SEED_TODOS) {
      await pool.query(
        `INSERT INTO ${t('eval_todos')}
           (id, seed_key, severity, title, detail, target_page, action_label, needs_action, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (seed_key) WHERE seed_key <> '' DO UPDATE SET
           severity = EXCLUDED.severity, title = EXCLUDED.title, detail = EXCLUDED.detail,
           target_page = EXCLUDED.target_page, action_label = EXCLUDED.action_label,
           needs_action = EXCLUDED.needs_action, sort_order = EXCLUDED.sort_order`,
        [idOf('todo', row.seedKey), row.seedKey, row.severity, row.title, row.detail,
          row.targetPage, row.actionLabel, row.needsAction, row.sortOrder]
      )
    }

    // 先清掉上一轮平移前的旧日期，否则改锚点后会同时留下两段区间。
    await pool.query(`DELETE FROM ${t('eval_cost_days')}`)
    for (const row of SEED_COST_DAYS) {
      await pool.query(
        `INSERT INTO ${t('eval_cost_days')} (day, cost_cny, complete)
         VALUES ($1,$2,$3)
         ON CONFLICT (day) DO UPDATE SET cost_cny = EXCLUDED.cost_cny, complete = EXCLUDED.complete`,
        [at(row.date), row.costCny, row.complete]
      )
    }

    await pool.query('COMMIT')
  } catch (error) {
    await pool.query('ROLLBACK')
    throw error
  }
}

const CONFIG_PARAMS: Record<string, Record<string, string | number | boolean>> = {
  v3: {
    topK: 8, rerank: true, rerankTopN: 5, threshold: '0.35', rewrite: true,
    model: 'deepseek-flash', temperature: 0, maxTokens: 1200, judge: 'deepseek-chat',
    embedding: 'Qwen3-Embedding-0.6B', dim: 1024, chunk: 480, overlap: 80, splitter: 'section'
  },
  v2: {
    topK: 8, rerank: true, rerankTopN: 5, threshold: '0.30', rewrite: true,
    model: 'deepseek-flash', temperature: 0, maxTokens: 1000, judge: 'deepseek-chat',
    embedding: 'Qwen3-Embedding-0.6B', dim: 1024, chunk: 420, overlap: 60, splitter: 'section'
  },
  v1: {
    topK: 6, rerank: false, rerankTopN: 5, threshold: '0.25', rewrite: false,
    model: 'deepseek-flash', temperature: 0, maxTokens: 900, judge: 'deepseek-chat',
    embedding: 'qwen3-embedding-8b', dim: 1024, chunk: 380, overlap: 50, splitter: 'section'
  }
}

function paramsOf(label: string): Record<string, string | number | boolean> {
  return CONFIG_PARAMS[label]
}

