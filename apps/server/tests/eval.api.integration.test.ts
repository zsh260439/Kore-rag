import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { createEvalModule } from '../src/modules/eval/eval.module.js'
import type { EvalController } from '../src/modules/eval/eval.controller.js'
import type { EvalService } from '../src/modules/eval/eval.service.js'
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
let controller: EvalController
let lock: PoolClient | undefined

beforeAll(async () => {
  pool = new Pool({ connectionString: CONNECTION_STRING, max: 2 })
  lock = await acquireEvalLock(pool)
  await prepareEvalTestSchema(pool, SCHEMA_SQL)
  const module = createEvalModule({ pool, schema: EVAL_TEST_SCHEMA })
  service = module.service
  controller = module.controller
  await service.seedDemo()
})

afterAll(async () => {
  if (lock !== undefined) await releaseEvalLock(lock)
  await pool.end()
})

describe('EVAL-API-001 只读端点', () => {

  it('GET /api/eval/overview 返回 vpass 与四层权重', async () => {
    const res = await controller.overview()
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ ok: true, currentVersion: 'v12' })
    const body = res.body as { vpass: number; layers: Array<{ weight: number }> }
    expect(body.vpass).toBeGreaterThan(80)
    expect(body.layers.map((layer) => layer.weight)).toEqual([28, 28, 28, 16])
  })

  it('GET /api/eval/tasks 状态筛选与非法值校验', async () => {
    const ok = await controller.tasks('err')
    expect((ok.body as { tasks: Array<{ id: string }> }).tasks.map((row) => row.id)).toEqual(['E-1039'])
    const bad = await controller.tasks('nope')
    expect(bad.status).toBe(400)
    expect((bad.body as { code: string }).code).toBe('INVALID_INPUT')
  })

  /** Demo 报告绑定 E-1041（已完成且有逐题结果）；运行中的 E-1042 没有 case_runs，取它会得到空归因。 */
  it('GET /api/eval/report 默认取最近一次有逐题结果的已完成 run', async () => {
    const res = await controller.report()
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ ok: true, taskId: 'E-1041', failureCount: 2 })
  })

  it('GET /api/eval/cases?taskId 只返回指定 run 的逐题结果', async () => {
    const finished = await controller.cases(undefined, 'E-1041')
    expect((finished.body as { cases: unknown[] }).cases.length).toBeGreaterThan(0)

    const running = await controller.cases(undefined, 'E-1042')
    expect((running.body as { cases: unknown[] }).cases).toEqual([])
  })

  it('GET /api/eval/cases/:id 不存在时 404', async () => {
    const res = await controller.caseDetail('Q99')
    expect(res.status).toBe(404)
    expect((res.body as { code: string }).code).toBe('NOT_FOUND')
  })

  it('GET /api/eval/cases/:id?taskId 只返回该 run 的逐题详情', async () => {
    const missing = await controller.caseDetail('Q01', 'E-1042')
    expect(missing.status).toBe(404)
    expect((missing.body as { code: string }).code).toBe('NOT_FOUND')
  })

  it('GET /api/eval/config 返回当前参数与预设', async () => {
    const res = await controller.config()
    const body = res.body as {
      current: { label: string }
      params: Record<string, unknown>
      presets: Array<{ name: string }>
    }
    expect(body.current.label).toBe('v3')
    expect(body.params.threshold).toBe('0.35')
    expect(body.presets).toHaveLength(3)
  })

  it('GET /api/eval/docs 复用知识域真实文档', async () => {
    const res = await controller.docs()
    const body = res.body as { documents: Array<{ name: string }>; indexLabel: string }
    expect(body.indexLabel).toBe('v7')
    expect(body.documents.length).toBeGreaterThan(0)
  })

  it('GET /api/eval/prices 四条单价含月用量', async () => {
    const res = await controller.prices()
    const body = res.body as { prices: Array<{ operation: string; monthUsageLabel: string }> }
    expect(body.prices.map((row) => row.operation)).toEqual([
      'generation',
      'judge',
      'embedding',
      'rerank'
    ])
    expect(body.prices[0].monthUsageLabel).toBe('—')
  })
})

describe('EVAL-API-002 写端点', () => {

  it('POST /api/eval/tasks 缺字段返回 400，合法请求写入', async () => {
    const bad = await controller.createTask({ configLabel: '', indexLabel: 'v7', datasetLabel: 'v4' })
    expect(bad.status).toBe(400)
    const created = await controller.createTask({
      configLabel: 'v3',
      indexLabel: 'v7',
      datasetLabel: 'v4'
    })
    expect(created.status).toBe(201)
    const id = (created.body as { id: string }).id
    expect(id).toMatch(/^E-\d+$/)
    await controller.deleteTask(id)
  })

  it('POST /api/eval/index-versions 非法维度返回 400', async () => {
    const res = await controller.createIndexVersion({
      embedding: 'x',
      dimensions: 0.5,
      chunkSize: 420,
      overlap: 60,
      splitter: 'section'
    })
    expect(res.status).toBe(400)
  })

  it('PUT /api/eval/config/draft 生成新版本并切换当前', async () => {
    const before = await controller.config()
    const params = (before.body as { params: Record<string, string | number | boolean> }).params
    const saved = await controller.saveConfig({ params: { ...params, topK: 12 } })
    expect(saved.status).toBe(201)
    const after = await controller.config()
    const body = after.body as { current: { params: Record<string, unknown> } }
    expect(body.current.params.topK).toBe(12)
  })

  it('POST /api/eval/prompts/:key/rollback 缺 label 返回 400', async () => {
    const res = await controller.rollbackPrompt('answer', { label: '' })
    expect(res.status).toBe(400)
  })

  it('POST /api/eval/datasets/import 校验 kind 枚举', async () => {
    const res = await controller.importCases({
      name: 'x',
      cases: [
        {
          key: 'X1',
          question: 'q',
          kind: 'bogus' as 'fact',
          answer: '',
          score: null,
          passed: null,
          why: '',
          evidence: []
        }
      ]
    })
    expect(res.status).toBe(400)
  })

  it('POST /api/eval/datasets/import cases 非数组返回 400', async () => {
    const res = await controller.importCases({
      name: 'x',
      cases: 'not-an-array' as never
    })
    expect(res.status).toBe(400)
    expect((res.body as { code: string }).code).toBe('INVALID_INPUT')
  })

  it('POST /api/eval/datasets/import 成功落库并成为当前数据集', async () => {
    let datasetId = ''
    try {
      const res = await controller.importCases({
        name: '手工回归',
        cases: [
          {
            key: 'X1',
            question: '告警如何分级？',
            kind: 'fact',
            answer: '',
            score: null,
            passed: null,
            why: '',
            evidence: []
          },
          {
            key: 'X2',
            question: '跨库对比',
            kind: 'multi',
            answer: '',
            score: null,
            passed: null,
            why: '',
            evidence: []
          }
        ]
      })
      expect(res.status).toBe(201)
      const body = res.body as {
        id: string
        label: string
        caseCount: number
        factCount: number
        multiCount: number
        current: boolean
      }
      datasetId = body.id
      expect(body).toMatchObject({ caseCount: 2, factCount: 1, multiCount: 1, current: true })

      const cases = await controller.cases()
      expect((cases.body as { cases: Array<{ id: string }> }).cases.map((row) => row.id)).toEqual([
        'X1',
        'X2'
      ])
    } finally {
      if (datasetId !== '') {
        await pool.query(
          `DELETE FROM ${EVAL_TEST_SCHEMA}.eval_dataset_versions WHERE id = $1`,
          [datasetId]
        )
        await service.seedDemo()
      }
    }
  })
})
