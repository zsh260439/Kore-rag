import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { EvalService } from '../src/modules/eval/eval.service.js'
import {
  EVAL_TEST_SCHEMA,
  acquireEvalLock,
  prepareEvalTestSchema,
  releaseEvalLock
} from './fixtures/eval-reset.js'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { PoolClient } from 'pg'

const CONNECTION_STRING = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
const SCHEMA_SQL = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../src/modules/eval/internal/eval-schema.sql'),
  'utf8'
)

const CASES = {
  smoke: [
    {
      id: 'SMK-001',
      source_format: 'pdf_native',
      query_type: 'single_hop',
      difficulty: 'easy',
      question: '沉降报警值是多少？',
      ground_truth: '报警值为 20 毫米。',
      reference_contexts: ['报警值为 20 毫米，控制值为 30 毫米。'],
      source_file: 'S01-地铁盾构区间监测周报.pdf'
    },
    {
      id: 'SMK-002',
      source_format: 'docx_standard',
      query_type: 'multi_hop',
      difficulty: 'medium',
      question: '跨章节对比两条规则。',
      ground_truth: '两条规则分别是 A 和 B。',
      reference_contexts: ['规则 A。', '规则 B。'],
      source_file: 'S19-数据中心的液冷改造方案.docx'
    },
    {
      id: 'SMK-003',
      source_format: 'md_normal',
      query_type: 'negative',
      difficulty: 'hard',
      question: '文档没有规定的数字是多少？',
      ground_truth: '文档没有规定该数字，无法确定。',
      reference_contexts: ['文档只规定了另一项要求。'],
      source_file: 'S29-API鉴权限流说明.md',
      expected_behavior: 'refuse'
    }
  ],
  full: [
    {
      id: 'FUL-001',
      source_format: 'pdf_native',
      query_type: 'table_extract',
      difficulty: 'hard',
      question: '表中登记人是谁？',
      ground_truth: '登记人为刘洋。',
      reference_contexts: ['F028-N21 | 主设备 | 刘洋'],
      source_file: 'F028-海洋气象台暴雨预警维护手册.pdf'
    },
    {
      id: 'FUL-002',
      source_format: 'txt',
      query_type: 'ambiguous',
      difficulty: 'easy',
      question: '这条记录想表达什么？',
      ground_truth: '表达巡检结果正常。',
      reference_contexts: ['巡检结果正常。'],
      source_file: 'F450-西部电网输电运检中心架空线路监测方案.md'
    },
    {
      id: 'FUL-003',
      source_format: 'docx_standard',
      query_type: 'multi_hop',
      difficulty: 'medium',
      question: '两版预案的响应时限差多少？',
      ground_truth: '新版比旧版快 10 分钟。',
      reference_contexts: ['旧版 30 分钟。', '新版 20 分钟。'],
      source_file: 'F101-城市内涝应急预案.docx'
    },
    {
      id: 'FUL-004',
      source_format: 'md_normal',
      query_type: 'negative',
      difficulty: 'hard',
      question: '文档规定的赔付比例是多少？',
      ground_truth: '文档没有规定赔付比例。',
      reference_contexts: ['文档只规定了申报流程。'],
      source_file: 'F200-理赔服务说明.md',
      expected_behavior: 'refuse'
    }
  ],
  corpus: [
    { id: 'F028', facts: [{ id: 'F028-1' }, { id: 'F028-2' }] },
    { id: 'F101', facts: [{ id: 'F101-1' }, { id: 'F101-2' }, { id: 'F101-3' }, { id: 'F101-4' }] }
  ]
}

let pool: Pool
let service: EvalService
let lock: PoolClient | undefined
let dir = ''

beforeAll(async () => {
  pool = new Pool({ connectionString: CONNECTION_STRING, max: 2 })
  lock = await acquireEvalLock(pool)
  await prepareEvalTestSchema(pool, SCHEMA_SQL)
  service = new EvalService({ pool, schema: EVAL_TEST_SCHEMA })
  await service.seedDemo()

  dir = await mkdtemp(join(tmpdir(), 'eval-frozen-'))
  await mkdir(join(dir, 'smoke'), { recursive: true })
  await mkdir(join(dir, 'full'), { recursive: true })
  await writeFile(join(dir, 'smoke/smoke.json'), JSON.stringify(CASES.smoke, null, 2), 'utf8')
  await writeFile(join(dir, 'full/full.json'), JSON.stringify(CASES.full, null, 2), 'utf8')
  await writeFile(join(dir, 'full/corpus.json'), JSON.stringify(CASES.corpus, null, 2), 'utf8')
})

afterAll(async () => {
  await pool.query(
    `DELETE FROM ${EVAL_TEST_SCHEMA}.eval_dataset_versions WHERE source LIKE 'docs/eval/frozen/%'`
  )
  if (dir !== '') await rm(dir, { recursive: true, force: true })
  if (lock !== undefined) await releaseEvalLock(lock)
  await pool.end()
})

async function frozenSnapshot() {
  const datasets = await pool.query(
    `SELECT id, source, split, meta, is_current
       FROM ${EVAL_TEST_SCHEMA}.eval_dataset_versions
      WHERE source LIKE 'docs/eval/frozen/%'
      ORDER BY source`
  )
  const cases = await pool.query(
    `SELECT c.case_key, c.question, c.kind, c.answer, c.score, c.passed, c.why,
            c.query_type, c.difficulty, c.source_format, c.source_doc_id,
            c.source_file, c.reference_contexts, c.expected_behavior,
            c.evidence, c.spans, c.sort_order
       FROM ${EVAL_TEST_SCHEMA}.eval_cases c
       JOIN ${EVAL_TEST_SCHEMA}.eval_dataset_versions d ON d.id = c.dataset_version_id
      WHERE d.source LIKE 'docs/eval/frozen/%'
      ORDER BY d.source, c.sort_order`
  )
  const runs = await pool.query(
    `SELECT count(*)::int AS count
       FROM ${EVAL_TEST_SCHEMA}.eval_case_runs r
       JOIN ${EVAL_TEST_SCHEMA}.eval_cases c ON c.id = r.case_id
       JOIN ${EVAL_TEST_SCHEMA}.eval_dataset_versions d ON d.id = c.dataset_version_id
      WHERE d.source LIKE 'docs/eval/frozen/%'`
  )
  return {
    datasets: datasets.rows,
    cases: cases.rows,
    runs: (runs.rows[0] as { count: number }).count
  }
}

describe('EVAL-FROZEN-001 冻结集导入', () => {
  it('冒烟/全量数据集按真实字段落库，评分字段留空', async () => {
    const results = await service.seedFrozen(dir)
    expect(results.map((row) => [row.split, row.caseCount, row.created])).toEqual([
      ['smoke', 3, true],
      ['full', 4, true]
    ])

    const datasets = await service.datasets()
    const smoke = datasets.find((row) => row.name === '冻结冒烟集')!
    const full = datasets.find((row) => row.name === '冻结全量集')!
    expect(smoke).toMatchObject({
      caseCount: 3,
      factCount: 1,
      multiCount: 1,
      refusalCount: 1,
      source: 'docs/eval/frozen/smoke/smoke.json',
      goldFactCount: 0,
      current: true
    })
    expect(full).toMatchObject({
      caseCount: 4,
      factCount: 1,
      multiCount: 2,
      refusalCount: 1,
      source: 'docs/eval/frozen/full/full.json',
      goldFactCount: 6,
      current: false
    })

    const rows = await pool.query(
      `SELECT c.case_key, c.kind, c.answer, c.score, c.passed, c.why,
              c.query_type, c.difficulty, c.source_format, c.source_doc_id,
              c.source_file, c.reference_contexts, c.expected_behavior, c.evidence, c.spans
         FROM ${EVAL_TEST_SCHEMA}.eval_cases c
         JOIN ${EVAL_TEST_SCHEMA}.eval_dataset_versions d ON d.id = c.dataset_version_id
        WHERE d.source = 'docs/eval/frozen/smoke/smoke.json'
        ORDER BY c.sort_order`
    )
    expect(rows.rows).toHaveLength(3)
    expect(rows.rows[0]).toMatchObject({
      case_key: 'SMK-001',
      kind: 'fact',
      answer: '报警值为 20 毫米。',
      score: null,
      passed: null,
      why: '',
      query_type: 'single_hop',
      difficulty: 'easy',
      source_format: 'pdf_native',
      source_doc_id: 'S01',
      source_file: 'S01-地铁盾构区间监测周报.pdf',
      expected_behavior: 'answer',
      spans: []
    })
    expect(rows.rows[0].reference_contexts).toEqual(['报警值为 20 毫米，控制值为 30 毫米。'])
    expect(rows.rows[0].evidence).toEqual([
      { document: 'S01-地铁盾构区间监测周报.pdf', snippet: '报警值为 20 毫米，控制值为 30 毫米。', score: null }
    ])
    expect(rows.rows[2]).toMatchObject({ kind: 'refusal', expected_behavior: 'refuse' })

    const detail = await service.caseDetail('SMK-001')
    expect(detail).toMatchObject({ id: 'SMK-001', taskId: '', runId: null, answerKind: 'ground_truth' })

    const split = await pool.query(
      `SELECT split, meta FROM ${EVAL_TEST_SCHEMA}.eval_dataset_versions
        WHERE source = 'docs/eval/frozen/smoke/smoke.json'`
    )
    expect(split.rows[0].split).toBe('smoke')
    expect(split.rows[0].meta.sourceSha256).toBe(
      createHash('sha256')
        .update(readFileSync(join(dir, 'smoke/smoke.json'), 'utf8'))
        .digest('hex')
    )
    expect(split.rows[0].meta.distributions.queryType).toEqual({
      single_hop: 1,
      multi_hop: 1,
      negative: 1
    })

    const fullRows = await pool.query(
      `SELECT c.case_key, c.question, c.kind, c.answer, c.score, c.passed, c.why,
              c.query_type, c.difficulty, c.source_format,
              c.source_doc_id, c.source_file, c.reference_contexts,
              c.expected_behavior, c.evidence, c.spans
         FROM ${EVAL_TEST_SCHEMA}.eval_cases c
         JOIN ${EVAL_TEST_SCHEMA}.eval_dataset_versions d ON d.id = c.dataset_version_id
        WHERE d.source = 'docs/eval/frozen/full/full.json'
        ORDER BY c.sort_order`
    )
    expect(fullRows.rows.map((row) => row.kind)).toEqual(['fact', 'multi', 'multi', 'refusal'])
    expect(fullRows.rows[0]).toMatchObject({
      case_key: 'FUL-001',
      kind: 'fact',
      question: '表中登记人是谁？',
      answer: '登记人为刘洋。',
      score: null,
      passed: null,
      why: '',
      query_type: 'table_extract',
      difficulty: 'hard',
      source_format: 'pdf_native',
      source_doc_id: 'F028',
      source_file: 'F028-海洋气象台暴雨预警维护手册.pdf',
      expected_behavior: 'answer',
      spans: []
    })
    expect(fullRows.rows[0].reference_contexts).toEqual(['F028-N21 | 主设备 | 刘洋'])
    expect(fullRows.rows[0].evidence).toEqual([
      {
        document: 'F028-海洋气象台暴雨预警维护手册.pdf',
        snippet: 'F028-N21 | 主设备 | 刘洋',
        score: null
      }
    ])
    expect(fullRows.rows[1]).toMatchObject({ case_key: 'FUL-002', kind: 'multi', query_type: 'ambiguous' })
    expect(fullRows.rows[2]).toMatchObject({ case_key: 'FUL-003', kind: 'multi', query_type: 'multi_hop' })
    expect(fullRows.rows[3]).toMatchObject({
      case_key: 'FUL-004',
      kind: 'refusal',
      expected_behavior: 'refuse'
    })
    for (const row of fullRows.rows) {
      expect(row.score).toBeNull()
      expect(row.passed).toBeNull()
      expect(row.why).toBe('')
      expect(row.spans).toEqual([])
      expect(row.evidence).toHaveLength(row.reference_contexts.length)
      expect(row.evidence.every((item: { document: string }) => item.document === row.source_file)).toBe(true)
    }

    const fullSplit = await pool.query(
      `SELECT split, meta FROM ${EVAL_TEST_SCHEMA}.eval_dataset_versions
        WHERE source = 'docs/eval/frozen/full/full.json'`
    )
    expect(fullSplit.rows[0].split).toBe('full')
    expect(fullSplit.rows[0].meta.sourceSha256).toBe(
      createHash('sha256')
        .update(readFileSync(join(dir, 'full/full.json'), 'utf8'))
        .digest('hex')
    )
    expect(fullSplit.rows[0].meta.distributions).toMatchObject({
      queryType: { table_extract: 1, ambiguous: 1, multi_hop: 1, negative: 1 },
      sourceFormat: { pdf_native: 1, txt: 1, docx_standard: 1, md_normal: 1 },
      difficulty: { hard: 2, easy: 1, medium: 1 },
      expectedBehavior: { answer: 3, refuse: 1 }
    })
  })

  it('可以显式切换到全量集，并按 id 保证只有一个当前集', async () => {
    await service.seedFrozen(dir, 'full')
    const datasets = await service.datasets()
    expect(datasets.filter((row) => row.current).map((row) => row.name)).toEqual(['冻结全量集'])
    expect(datasets.filter((row) => row.name === '冻结冒烟集')[0].current).toBe(false)
  })

  it('重复导入保持 label，不产生重复 case', async () => {
    const first = await service.seedFrozen(dir)
    const smoke = first.find((row) => row.split === 'smoke')!
    await pool.query(
      `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_cases
         (id, dataset_version_id, case_key, question, kind)
       VALUES ('00000000-0000-4000-8000-000000000001', $1, 'SMK-OLD', '旧题', 'fact')`,
      [smoke.id]
    )
    await pool.query(
      `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_case_runs
         (id, task_id, case_id, run_id, status, score, passed)
       SELECT '00000000-0000-4000-8000-000000000002', 'E-1041', id,
              'tr-smk-001', 'ok', 1, true
         FROM ${EVAL_TEST_SCHEMA}.eval_cases
        WHERE dataset_version_id = $1 AND case_key = 'SMK-001'`,
      [smoke.id]
    )
    const second = await service.seedFrozen(dir)
    expect(second.map((row) => row.label)).toEqual(first.map((row) => row.label))

    const counts = await pool.query(
      `SELECT d.source, count(c.id)::int AS c
         FROM ${EVAL_TEST_SCHEMA}.eval_dataset_versions d
         LEFT JOIN ${EVAL_TEST_SCHEMA}.eval_cases c ON c.dataset_version_id = d.id
        WHERE d.source LIKE 'docs/eval/frozen/%'
        GROUP BY d.source ORDER BY d.source`
    )
    expect(counts.rows).toEqual([
      { source: 'docs/eval/frozen/full/full.json', c: 4 },
      { source: 'docs/eval/frozen/smoke/smoke.json', c: 3 }
    ])
    const run = await pool.query(
      `SELECT r.run_id, c.case_key
         FROM ${EVAL_TEST_SCHEMA}.eval_case_runs r
         JOIN ${EVAL_TEST_SCHEMA}.eval_cases c ON c.id = r.case_id
        WHERE r.id = '00000000-0000-4000-8000-000000000002'`
    )
    expect(run.rows).toEqual([{ run_id: 'tr-smk-001', case_key: 'SMK-001' }])
    const stale = await pool.query(
      `SELECT 1 FROM ${EVAL_TEST_SCHEMA}.eval_cases
        WHERE dataset_version_id = $1 AND case_key = 'SMK-OLD'`,
      [smoke.id]
    )
    expect(stale.rowCount).toBe(0)
  })

  it('未知 query_type 明确失败，不静默落库', async () => {
    const badDir = await mkdtemp(join(tmpdir(), 'eval-frozen-bad-'))
    await mkdir(join(badDir, 'smoke'), { recursive: true })
    await writeFile(
      join(badDir, 'smoke/smoke.json'),
      JSON.stringify([{ ...CASES.smoke[0], query_type: 'unknown_type' }]),
      'utf8'
    )
    const before = await frozenSnapshot()
    try {
      await expect(service.seedFrozen(badDir)).rejects.toThrow('query_type 未知')
      expect(await frozenSnapshot()).toEqual(before)
    } finally {
      await rm(badDir, { recursive: true, force: true })
    }
  })

  it.each([
    ['非法 JSON', '{', '不是合法 JSON'],
    ['顶层不是数组', '{}', '顶层必须是数组'],
    ['元素不是对象', '[1]', '必须是对象'],
    ['缺少 question', JSON.stringify([{ ...CASES.smoke[0], question: undefined }]), '缺少 question'],
    ['reference_contexts 非法', JSON.stringify([{ ...CASES.smoke[0], reference_contexts: [1] }]), 'reference_contexts 非法'],
    ['reference_contexts 空字符串', JSON.stringify([{ ...CASES.smoke[0], reference_contexts: [''] }]), 'reference_contexts 非法'],
    ['expected_behavior 非法', JSON.stringify([{ ...CASES.smoke[0], expected_behavior: 'maybe' }]), 'expected_behavior 非法'],
    ['negative 标 answer', JSON.stringify([{ ...CASES.smoke[2], expected_behavior: 'answer' }]), 'negative 用例不能标 answer'],
    ['source_file 无编号', JSON.stringify([{ ...CASES.smoke[0], source_file: '无编号.pdf' }]), 'source_file 缺少文档编号']
  ])('%s 明确失败', async (_label, content, message) => {
    const badDir = await mkdtemp(join(tmpdir(), 'eval-frozen-bad-'))
    await mkdir(join(badDir, 'smoke'), { recursive: true })
    await writeFile(join(badDir, 'smoke/smoke.json'), content, 'utf8')
    const before = await frozenSnapshot()
    try {
      await expect(service.seedFrozen(badDir)).rejects.toThrow(message)
      expect(await frozenSnapshot()).toEqual(before)
    } finally {
      await rm(badDir, { recursive: true, force: true })
    }
  })

  it('目录为空、缺少 corpus 或切换未导入的 split 都明确失败', async () => {
    const emptyDir = await mkdtemp(join(tmpdir(), 'eval-frozen-empty-'))
    const noCorpusDir = await mkdtemp(join(tmpdir(), 'eval-frozen-corpus-'))
    await mkdir(join(noCorpusDir, 'full'), { recursive: true })
    await writeFile(join(noCorpusDir, 'full/full.json'), JSON.stringify(CASES.full), 'utf8')
    const before = await frozenSnapshot()
    try {
      await expect(service.seedFrozen(emptyDir)).rejects.toThrow('未找到冻结评测集')
      await expect(service.seedFrozen(noCorpusDir)).rejects.toThrow('ENOENT')
      await expect(service.seedFrozen(noCorpusDir, 'full')).rejects.toThrow('ENOENT')
      expect(await frozenSnapshot()).toEqual(before)
    } finally {
      await rm(emptyDir, { recursive: true, force: true })
      await rm(noCorpusDir, { recursive: true, force: true })
    }
  })

  it('空数组明确失败，不清空已有冻结集', async () => {
    await service.seedFrozen(dir)
    const before = await frozenSnapshot()
    const emptySet = await mkdtemp(join(tmpdir(), 'eval-frozen-empty-set-'))
    await mkdir(join(emptySet, 'smoke'), { recursive: true })
    await writeFile(join(emptySet, 'smoke/smoke.json'), '[]', 'utf8')
    try {
      await expect(service.seedFrozen(emptySet)).rejects.toThrow('不能为空')
      expect(await frozenSnapshot()).toEqual(before)
    } finally {
      await rm(emptySet, { recursive: true, force: true })
    }
  })

  it('corpus 顶层或 facts 结构非法时明确失败', async () => {
    const badTop = await mkdtemp(join(tmpdir(), 'eval-frozen-corpus-top-'))
    const badFacts = await mkdtemp(join(tmpdir(), 'eval-frozen-corpus-facts-'))
    for (const path of [badTop, badFacts]) {
      await mkdir(join(path, 'full'), { recursive: true })
      await writeFile(join(path, 'full/full.json'), JSON.stringify(CASES.full), 'utf8')
    }
    await writeFile(join(badTop, 'full/corpus.json'), '{}', 'utf8')
    await writeFile(
      join(badFacts, 'full/corpus.json'),
      JSON.stringify([{ id: 'F028', facts: 'not-array' }]),
      'utf8'
    )
    const before = await frozenSnapshot()
    try {
      await expect(service.seedFrozen(badTop)).rejects.toThrow('corpus.json 顶层必须是数组')
      await expect(service.seedFrozen(badFacts)).rejects.toThrow('facts 必须是数组')
      expect(await frozenSnapshot()).toEqual(before)
    } finally {
      await rm(badTop, { recursive: true, force: true })
      await rm(badFacts, { recursive: true, force: true })
    }
  })

  it('currentSplit 不在本次文件里时拒绝切换', async () => {
    const smokeOnly = await mkdtemp(join(tmpdir(), 'eval-frozen-smoke-'))
    await mkdir(join(smokeOnly, 'smoke'), { recursive: true })
    await writeFile(join(smokeOnly, 'smoke/smoke.json'), JSON.stringify(CASES.smoke), 'utf8')
    const before = await frozenSnapshot()
    try {
      await expect(service.seedFrozen(smokeOnly, 'full')).rejects.toThrow('当前集 full 未导入')
      expect(await frozenSnapshot()).toEqual(before)
    } finally {
      await rm(smokeOnly, { recursive: true, force: true })
    }
  })

  it('源文件哈希变化时清理旧逐题结果并重置 case 评分', async () => {
    await service.seedFrozen(dir)
    const rows = await pool.query(
      `SELECT c.id AS case_id
         FROM ${EVAL_TEST_SCHEMA}.eval_dataset_versions d
         JOIN ${EVAL_TEST_SCHEMA}.eval_cases c ON c.dataset_version_id = d.id
        WHERE d.source = 'docs/eval/frozen/smoke/smoke.json' AND c.case_key = 'SMK-001'`
    )
    const row = rows.rows[0] as { case_id: string }
    await pool.query(
      `INSERT INTO ${EVAL_TEST_SCHEMA}.eval_case_runs
         (id, task_id, case_id, run_id, status, score, passed)
       VALUES ('00000000-0000-4000-8000-000000000003', 'E-1041', $1,
               'tr-smk-001', 'ok', 1, true)`,
      [row.case_id]
    )
    await pool.query(
      `UPDATE ${EVAL_TEST_SCHEMA}.eval_cases
          SET score = 1, passed = true, why = '旧结果'
        WHERE id = $1`,
      [row.case_id]
    )

    const changed = CASES.smoke.map((item, index) =>
      index === 0 ? { ...item, question: '沉降报警值更新为多少？' } : item
    )
    await writeFile(join(dir, 'smoke/smoke.json'), JSON.stringify(changed, null, 2), 'utf8')
    await service.seedFrozen(dir)

    const result = await pool.query(
      `SELECT c.score, c.passed, c.why,
              (SELECT count(*)::int FROM ${EVAL_TEST_SCHEMA}.eval_case_runs r
                WHERE r.case_id = c.id) AS runs
         FROM ${EVAL_TEST_SCHEMA}.eval_cases c
        WHERE c.id = $1`,
      [row.case_id]
    )
    expect(result.rows[0]).toEqual({ score: null, passed: null, why: '', runs: 0 })
  })
})
