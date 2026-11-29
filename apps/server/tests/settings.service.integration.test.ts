import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Pool, type PoolClient } from 'pg'
import { countRuntimeOverrides } from '@kore/share-type'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { createSettingsModule } from '../src/modules/settings/settings.module.js'
import type { SettingsService } from '../src/modules/settings/settings.service.js'
import { toRetrievalConfig } from '../src/modules/settings/internal/to-retrieval-config.js'
import { RetrievalService } from '../src/modules/retrieval/retrieval.service.js'
import { RagRunExecutor } from '../src/modules/runs/rag-run-executor.js'
import { createFixedPlan } from '../src/modules/query/fixed-plan.js'
import { rewriteOnce } from '../src/modules/query/rewrite.service.js'
import { createPort } from './fixtures/retrieval-port.js'
import { CORPUS } from './fixtures/corpus.js'
import { createGenerator } from './fixtures/generator.js'
import { createClock } from './fixtures/clock.js'
import { makeSnapshot } from './fixtures/snapshot.js'

const CONNECTION_STRING = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
/** 设置集成测试独占 schema：测试 TRUNCATE 不得清掉开发库 kore 里的真实发布配置。 */
const TEST_SCHEMA = 'kore_settings_test'

let pool: Pool
let service: SettingsService
let lock: PoolClient | undefined

beforeAll(async () => {
  pool = new Pool({ connectionString: CONNECTION_STRING, max: 2 })
  lock = await pool.connect()
  await lock.query('SELECT pg_advisory_lock($1)', [73_410_002])
  const module = createSettingsModule({ pool, schema: TEST_SCHEMA })
  service = module.service
})

/** 每条用例自带基线：清空本 schema 的版本行，避免依赖上一条用例的发布结果。 */
beforeEach(async () => {
  await pool.query(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`)
  await service.ensureSchema()
})

afterAll(async () => {
  if (lock !== undefined) {
    await lock.query('SELECT pg_advisory_unlock($1)', [73_410_002])
    lock.release()
  }
  await pool.query(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`)
  await pool.end()
})

describe('SETTINGS-SERVICE-001 全局与单库配置版本', () => {
  it('ensureSchema 尊重装配 schema，不写死 kore', async () => {
    const exists = await pool.query(
      `SELECT to_regclass($1) IS NOT NULL AS present`,
      [`${TEST_SCHEMA}.runtime_settings_versions`]
    )
    expect((exists.rows[0] as { present: boolean }).present).toBe(true)
  })

  it('空库读取返回 v4 默认值，版本号 0', async () => {
    const state = await service.readState(null)
    expect(state.scope).toBe('global')
    expect(state.version).toBe(0)
    expect(state.values['retrieval.workspaceTopK']).toBe(4)
    expect(state.values['chunk.targetChars']).toBe(1400)
  })

  it('发布全局配置生成 v1，下一次读取返回新值', async () => {
    const saved = await service.publish(null, {
      ...(await service.readState(null)).values,
      'retrieval.workspaceTopK': 6
    })
    expect(saved.version).toBe(1)
    expect(saved.values['retrieval.workspaceTopK']).toBe(6)

    const read = await service.readState(null)
    expect(read.version).toBe(1)
    expect(read.values['retrieval.workspaceTopK']).toBe(6)
  })

  it('单库 override 只保存差异项，未覆盖字段继承全局', async () => {
    const kbId = '10000000-0000-4000-8000-000000000001'
    await service.publish(null, { ...(await service.readState(null)).values, 'retrieval.workspaceTopK': 6 })
    const saved = await service.publish(kbId, {
      ...(await service.readState(kbId)).values,
      'chunk.parser': 'pdf'
    })
    expect(saved.scope).toBe('kb')
    expect(saved.values['chunk.parser']).toBe('pdf')
    expect(saved.values['retrieval.workspaceTopK']).toBe(6)
    // toStrictEqual 会数出值为 undefined 的键，能抓住 diffValues 把缺失键算成差异的回归。
    expect(saved.override).toStrictEqual({ 'chunk.parser': 'pdf' })
  })

  it('从未发布过的单库：override 为空对象，不把缺失键算成差异', async () => {
    const state = await service.readState('10000000-0000-4000-8000-0000000000ff')

    expect(state.override).toStrictEqual({})
    expect(countRuntimeOverrides(state.global, state.override)).toBe(0)
  })

  it('越界值在发布入口被拒绝，不写入新版本', async () => {
    await service.publish(null, { ...(await service.readState(null)).values, 'retrieval.workspaceTopK': 6 })
    await expect(
      service.publish(null, {
        ...(await service.readState(null)).values,
        'retrieval.workspaceTopK': 99
      })
    ).rejects.toThrow('不能大于 12')
    expect((await service.readState(null)).version).toBe(1)
  })

  it('已发布配置能转换为检索执行参数（topK / 上下文预算 / 权重）', async () => {
    await service.publish(null, { ...(await service.readState(null)).values, 'retrieval.workspaceTopK': 6 })
    const state = await service.readState(null)
    const config = toRetrievalConfig(state.values)
    expect(config.finalK).toBe(6)
    expect(config.targetChars).toBe(1400)
    expect(config.bm25Weight).toBe(1)
    expect(config.vectorWeight).toBe(1)
    expect(config.queryAnalysisEnabled).toBe(true)
  })

  it('保存后下一次 run 使用新配置（finalK 进入计划）', async () => {
    await service.publish(null, { ...(await service.readState(null)).values, 'retrieval.workspaceTopK': 9 })

    const clock = createClock()
    const retrieval = new RetrievalService(createPort(CORPUS), { nowMs: () => clock.nowMs() })
    const executor = new RagRunExecutor({
      retrieval,
      generator: createGenerator(['ok[1]']),
      planner: (input, rewritten) => createFixedPlan(input, rewritten),
      rewrite: rewriteOnce,
      config: toRetrievalConfig((await service.readState(null)).values),
      configProvider: async () => toRetrievalConfig((await service.readState(null)).values),
      now: () => clock.now(),
      nowMs: () => clock.nowMs()
    })

    const execution = await executor.execute(makeSnapshot(), new AbortController().signal)
    const retrievalStage = execution.payload.stages.find(
      (stage) => stage.name === 'hybrid_retrieval'
    )
    expect(retrievalStage?.params).toMatchObject({ topK: 9 })
  })

  it('并发发布同一作用域时串行分配版本号，不撞唯一索引', async () => {
    const before = (await service.readState(null)).version
    await Promise.all(
      [5, 6, 7].map(async (topK) =>
        service.publish(null, {
          ...(await service.readState(null)).values,
          'retrieval.workspaceTopK': topK
        })
      )
    )

    const rows = await pool.query(
      `SELECT version, values, is_current FROM ${TEST_SCHEMA}.runtime_settings_versions
        WHERE scope = 'global' ORDER BY version`
    )
    const all = rows.rows as Array<{
      version: number
      values: Record<string, unknown>
      is_current: boolean
    }>
    const versions = all.map((row) => row.version)
    expect(versions).toHaveLength(before + 3)
    expect(versions.slice(-3)).toEqual([before + 1, before + 2, before + 3])
    expect(new Set(all.slice(-3).map((row) => row.values['retrieval.workspaceTopK']))).toEqual(
      new Set([5, 6, 7])
    )
    expect(all.filter((row) => row.is_current)).toHaveLength(1)
  })
})
