import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import { Pool, type PoolClient } from 'pg'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { createSettingsModule } from '../src/modules/settings/settings.module.js'
import { createChatModule } from '../src/modules/chat/chat.module.js'
import { createHttpServer } from '../src/bootstrap/http.adapter.js'
import { createGenerator } from './fixtures/generator.js'
import { CORPUS } from './fixtures/corpus.js'

const CONNECTION_STRING = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
/** HTTP 集成测试独占 schema：TRUNCATE 不得清掉开发库 kore 里的真实发布配置。 */
const TEST_SCHEMA = 'kore_settings_http_test'

let pool: Pool
let lock: PoolClient | undefined
let server: Server
let baseUrl: string

beforeAll(async () => {
  pool = new Pool({ connectionString: CONNECTION_STRING, max: 2 })
  lock = await pool.connect()
  await lock.query('SELECT pg_advisory_lock($1)', [73_410_003])

  await pool.query(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`)
  const settings = createSettingsModule({ pool, schema: TEST_SCHEMA })
  await settings.service.ensureSchema()

  const chat = createChatModule({
    corpus: CORPUS,
    generator: createGenerator(['ok[1]'])
  })
  server = createHttpServer(chat.controller, undefined, undefined, undefined, settings.controller)
  server.listen(0)
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('测试端口未分配')
  baseUrl = `http://127.0.0.1:${address.port}`
})

/** 每条用例从空库开始：清空版本行，不依赖前一条用例发布的配置。 */
beforeEach(async () => {
  await pool.query(`DELETE FROM ${TEST_SCHEMA}.runtime_settings_versions`)
})

afterAll(async () => {
  server.close()
  if (lock !== undefined) {
    await lock.query('SELECT pg_advisory_unlock($1)', [73_410_003])
    lock.release()
  }
  await pool.query(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`)
  await pool.end()
})

async function putJson(path: string, body: unknown): Promise<{ status: number; body: any }> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  })
  return { status: response.status, body: await response.json() }
}

describe('SETTINGS-HTTP-001 读取与发布', () => {
  it('GET 空库返回 v4 默认值与版本 0', async () => {
    const response = await fetch(`${baseUrl}/api/settings`)
    expect(response.status).toBe(200)
    const body = (await response.json()) as Record<string, any>
    expect(body.ok).toBe(true)
    expect(body.scope).toBe('global')
    expect(body.version).toBe(0)
    expect(body.values['retrieval.workspaceTopK']).toBe(4)
    expect(Object.keys(body.values)).toHaveLength(21)
  })

  it('PUT 发布全局配置返回 201，下一次 GET 读到新值', async () => {
    const first = (await fetch(`${baseUrl}/api/settings`).then((res) => res.json())) as Record<
      string,
      any
    >
    const saved = await putJson('/api/settings', {
      values: { ...first.values, 'retrieval.workspaceTopK': 7 }
    })

    expect(saved.status).toBe(201)
    expect(saved.body.version).toBe(1)
    expect(saved.body.values['retrieval.workspaceTopK']).toBe(7)

    const read = (await fetch(`${baseUrl}/api/settings`).then((res) => res.json())) as Record<
      string,
      any
    >
    expect(read.values['retrieval.workspaceTopK']).toBe(7)
  })

  it('单库 PUT 只落差异项，GET 返回合并后的有效值与 override', async () => {
    const kbId = '10000000-0000-4000-8000-0000000000aa'
    const base = (await fetch(`${baseUrl}/api/settings`).then((res) => res.json())) as Record<
      string,
      any
    >
    await putJson('/api/settings', {
      values: { ...base.values, 'retrieval.workspaceTopK': 7 }
    })
    const current = (await fetch(`${baseUrl}/api/settings?kbId=${kbId}`).then((res) =>
      res.json(),
    )) as Record<string, any>
    const saved = await putJson(`/api/settings?kbId=${kbId}`, {
      values: { ...current.values, 'chunk.parser': 'docx' }
    })

    expect(saved.status).toBe(201)
    expect(saved.body.scope).toBe('kb')
    expect(saved.body.override).toEqual({ 'chunk.parser': 'docx' })
    expect(saved.body.values['retrieval.workspaceTopK']).toBe(7)

    await pool.query(`DELETE FROM ${TEST_SCHEMA}.runtime_settings_versions WHERE scope = $1`, [
      kbId
    ])
  })

  it('越界值返回 400 INVALID_INPUT，且不写新版本', async () => {
    const current = (await fetch(`${baseUrl}/api/settings`).then((res) => res.json())) as Record<
      string,
      any
    >
    const before = current.version
    const result = await putJson('/api/settings', {
      values: { ...current.values, 'retrieval.workspaceTopK': 99 }
    })

    expect(result.status).toBe(400)
    expect(result.body.code).toBe('INVALID_INPUT')
    expect(result.body.message).toContain('不能大于 12')

    const after = (await fetch(`${baseUrl}/api/settings`).then((res) => res.json())) as Record<
      string,
      any
    >
    expect(after.version).toBe(before)
  })

  it('非法 JSON 返回 400，而不是 500', async () => {
    const result = await putJson('/api/settings', '{"values":')
    expect(result.status).toBe(400)
    expect(result.body.code).toBe('INVALID_INPUT')
  })

  it('缺少 values 对象返回 400，不落版本', async () => {
    const before = (await fetch(`${baseUrl}/api/settings`).then((res) => res.json())) as Record<
      string,
      any
    >
    const result = await putJson('/api/settings', { values: [] })

    expect(result.status).toBe(400)
    expect(result.body.message).toContain('values')

    const after = (await fetch(`${baseUrl}/api/settings`).then((res) => res.json())) as Record<
      string,
      any
    >
    expect(after.version).toBe(before.version)
  })

  it('PUT 拒绝非 JSON Content-Type，阻断跨站简单请求写配置', async () => {
    const response = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ values: {} })
    })
    expect(response.status).toBe(415)
    expect(((await response.json()) as { code: string }).code).toBe('UNSUPPORTED_MEDIA_TYPE')
  })

  it('CORS 预检允许 PUT，浏览器可提交设置', async () => {
    const response = await fetch(`${baseUrl}/api/settings`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'PUT'
      }
    })
    expect(response.headers.get('access-control-allow-methods')).toContain('PUT')
  })
})
