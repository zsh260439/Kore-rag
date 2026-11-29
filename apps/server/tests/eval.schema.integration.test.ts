import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import {
  EVAL_TEST_SCHEMA,
  acquireEvalLock,
  evalTestSchemaSql,
  prepareEvalTestSchema,
  releaseEvalLock
} from './fixtures/eval-reset.js'
import type { PoolClient } from 'pg'

const CONNECTION_STRING = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
const SCHEMA_SQL = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../src/modules/eval/internal/eval-schema.sql'),
  'utf8'
)

const EXPECTED_TABLES = [
  'eval_config_versions',
  'eval_index_versions',
  'eval_presets',
  'eval_dataset_versions',
  'eval_cases',
  'eval_prompt_templates',
  'eval_prompt_versions',
  'eval_tasks',
  'eval_metric_versions',
  'eval_case_runs',
  'eval_activity_events',
  'eval_todos',
  'eval_usage_records',
  'eval_price_versions',
  'eval_trace_spans',
  'eval_cost_days',
  'eval_cost_months'
]

let pool: Pool
let lock: PoolClient | undefined

/**
 * DB 不可用时显式 skip 而不是静默 return：4 个 it 若都 return，文件会显示绿色但零断言，
 * 等于把「没跑」伪装成「通过」。收集阶段先探测一次连接，结果写进报告。
 */
const probe = new Pool({
  connectionString: CONNECTION_STRING,
  max: 1,
  connectionTimeoutMillis: 2000
})
const dbAvailable = await probe
  .query('SELECT 1')
  .then(() => true)
  .catch(() => false)
await probe.end()

describe.skipIf(!dbAvailable)('EVAL-SCHEMA-001 评测域建表', () => {
  beforeAll(async () => {
    pool = new Pool({ connectionString: CONNECTION_STRING, max: 2 })
    lock = await acquireEvalLock(pool)
    await prepareEvalTestSchema(pool, SCHEMA_SQL)
  })

  afterAll(async () => {
    if (lock !== undefined) await releaseEvalLock(lock)
    await pool.end()
  })

  it('建表脚本幂等：连续执行两次不报错', async () => {
    await expect(pool.query(evalTestSchemaSql(SCHEMA_SQL))).resolves.toBeDefined()
  })

  it('17 张评测表全部存在于 kore schema', async () => {
    const result = await pool.query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = $1 AND table_name LIKE 'eval_%'
        ORDER BY table_name`,
      [EVAL_TEST_SCHEMA]
    )
    const names = (result.rows as Array<{ table_name: string }>).map((row) => row.table_name)
    expect(names).toEqual([...EXPECTED_TABLES].sort())
  })

  it('配置版本与索引版本各有唯一当前行约束', async () => {
    const result = await pool.query(
      `SELECT indexname FROM pg_indexes
        WHERE schemaname = $1
          AND indexname IN ('eval_config_versions_current_idx', 'eval_index_versions_current_idx')`,
      [EVAL_TEST_SCHEMA]
    )
    expect(result.rows).toHaveLength(2)
  })

  it('评测任务表字段与 Demo 列一一对应', async () => {
    const result = await pool.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'eval_tasks'
        ORDER BY ordinal_position`,
      [EVAL_TEST_SCHEMA]
    )
    const columns = (result.rows as Array<{ column_name: string }>).map((row) => row.column_name)
    expect(columns).toEqual([
      'id',
      'status',
      'progress',
      'config_label',
      'index_label',
      'dataset_label',
      'preset_id',
      'pass_rate',
      'p95_seconds',
      'cost_cny',
      'started_at',
      'stage',
      'finished_at'
    ])
  })

  it('真实评测集字段完整：case 来源/题型/上下文与 dataset split/meta', async () => {
    const caseColumns = await pool.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'eval_cases'`,
      [EVAL_TEST_SCHEMA]
    )
    const names = (caseColumns.rows as Array<{ column_name: string }>).map((row) => row.column_name)
    expect(names).toEqual(
      expect.arrayContaining([
        'query_type',
        'difficulty',
        'source_format',
        'source_doc_id',
        'source_file',
        'reference_contexts',
        'expected_behavior'
      ])
    )

    const datasetColumns = await pool.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'eval_dataset_versions'`,
      [EVAL_TEST_SCHEMA]
    )
    expect(
      (datasetColumns.rows as Array<{ column_name: string }>).map((row) => row.column_name)
    ).toEqual(expect.arrayContaining(['split', 'meta']))
  })

  it('新字段有明确的类型与非空默认值，升级旧表不依赖应用层补齐', async () => {
    const caseColumns = await pool.query(
      `SELECT column_name, data_type, is_nullable, column_default
         FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'eval_cases'
          AND column_name = ANY($2)`,
      [EVAL_TEST_SCHEMA, ['query_type', 'difficulty', 'source_format', 'source_doc_id',
        'source_file', 'reference_contexts', 'expected_behavior']]
    )
    const cases = new Map(
      (caseColumns.rows as Array<{
        column_name: string
        data_type: string
        is_nullable: string
        column_default: string | null
      }>).map((row) => [row.column_name, row])
    )
    expect(cases.get('query_type')).toMatchObject({
      data_type: 'character varying',
      is_nullable: 'NO'
    })
    expect(cases.get('query_type')?.column_default).toContain("''")
    for (const field of ['difficulty', 'source_format', 'source_doc_id', 'source_file']) {
      expect(cases.get(field)).toMatchObject({ data_type: 'character varying', is_nullable: 'NO' })
      expect(cases.get(field)?.column_default).toContain("''")
    }
    expect(cases.get('reference_contexts')).toMatchObject({
      data_type: 'jsonb',
      is_nullable: 'NO',
      column_default: "'[]'::jsonb"
    })
    expect(cases.get('expected_behavior')).toMatchObject({
      is_nullable: 'NO',
      column_default: "'answer'::character varying"
    })

    const datasetColumns = await pool.query(
      `SELECT column_name, data_type, is_nullable, column_default
         FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'eval_dataset_versions'
          AND column_name = ANY($2)`,
      [EVAL_TEST_SCHEMA, ['split', 'meta']]
    )
    const datasets = new Map(
      (datasetColumns.rows as Array<{
        column_name: string
        data_type: string
        is_nullable: string
        column_default: string | null
      }>).map((row) => [row.column_name, row])
    )
    expect(datasets.get('split')).toMatchObject({
      is_nullable: 'NO',
      column_default: "'demo'::character varying"
    })
    expect(datasets.get('meta')).toMatchObject({
      data_type: 'jsonb',
      is_nullable: 'NO',
      column_default: "'{}'::jsonb"
    })
  })

  it('旧表缺少新字段时，重跑脚本会补齐且保留原行', async () => {
    await pool.query(
      `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_dataset_versions (id, label, name)
       VALUES ('00000000-0000-4000-8000-000000000010', 'v-old', '旧数据集')`
    )
    await pool.query(
      `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_cases
         (id, dataset_version_id, case_key, question, kind)
       VALUES ('00000000-0000-4000-8000-000000000011',
               '00000000-0000-4000-8000-000000000010', 'OLD-1', '旧题', 'fact')`
    )
    await pool.query(
      `ALTER TABLE ${EVAL_TEST_SCHEMA}.eval_cases
         DROP COLUMN query_type,
         DROP COLUMN difficulty,
         DROP COLUMN source_format,
         DROP COLUMN source_doc_id,
         DROP COLUMN source_file,
         DROP COLUMN reference_contexts,
         DROP COLUMN expected_behavior`
    )
    await pool.query(
      `ALTER TABLE ${EVAL_TEST_SCHEMA}.eval_dataset_versions
         DROP COLUMN split,
         DROP COLUMN meta`
    )

    await pool.query(evalTestSchemaSql(SCHEMA_SQL))

    const row = await pool.query(
      `SELECT c.query_type, c.difficulty, c.source_format, c.source_doc_id,
              c.source_file, c.reference_contexts, c.expected_behavior,
              d.split, d.meta
         FROM ${EVAL_TEST_SCHEMA}.eval_cases c
         JOIN ${EVAL_TEST_SCHEMA}.eval_dataset_versions d ON d.id = c.dataset_version_id
        WHERE c.case_key = 'OLD-1'`
    )
    expect(row.rows[0]).toEqual({
      query_type: '',
      difficulty: '',
      source_format: '',
      source_doc_id: '',
      source_file: '',
      reference_contexts: [],
      expected_behavior: 'answer',
      split: 'demo',
      meta: {}
    })
  })

  it('重跑迁移把旧 refusal 用例的默认 answer 纠正为 refuse', async () => {
    await pool.query(
      `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_dataset_versions (id, label, name)
       VALUES ('00000000-0000-4000-8000-000000000020', 'v-refusal', '旧拒答集')`
    )
    await pool.query(
      `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_cases
         (id, dataset_version_id, case_key, question, kind, expected_behavior)
       VALUES ('00000000-0000-4000-8000-000000000021',
               '00000000-0000-4000-8000-000000000020', 'OLD-R', '旧拒答题', 'refusal', 'answer')`
    )
    await pool.query(evalTestSchemaSql(SCHEMA_SQL))
    const result = await pool.query(
      `SELECT expected_behavior FROM ${EVAL_TEST_SCHEMA}.eval_cases
        WHERE case_key = 'OLD-R'`
    )
    expect(result.rows[0]).toEqual({ expected_behavior: 'refuse' })
  })
})
