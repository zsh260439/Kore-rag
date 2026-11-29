import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { Pool } from 'pg'
import { createPgPool } from '../src/modules/retrieval/pg/pg-connection.js'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'
import { createChatModule, resolveActiveKbScope } from '../src/modules/chat/chat.module.js'

const CONNECTION_STRING = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
const SCHEMA = `chat_scope_${randomUUID().replace(/-/g, '')}`

let pool: Pool

beforeAll(async () => {
  pool = createPgPool(CONNECTION_STRING)
  await pool.query(`CREATE SCHEMA ${SCHEMA}`)
  await pool.query(`
    CREATE TABLE ${SCHEMA}.knowledge_bases (
      id uuid PRIMARY KEY,
      status varchar(20) NOT NULL,
      current_index_version_id uuid,
      updated_at timestamptz NOT NULL
    )
  `)
  await pool.query(`
    INSERT INTO ${SCHEMA}.knowledge_bases (id, status, current_index_version_id, updated_at) VALUES
      ('00000000-0000-4000-8000-00000000000a', 'active',   '00000000-0000-4000-8000-0000000000aa', '2026-11-29T10:00:00Z'),
      ('00000000-0000-4000-8000-00000000000b', 'active',   '00000000-0000-4000-8000-0000000000bb', '2026-11-29T11:00:00Z'),
      ('00000000-0000-4000-8000-00000000000c', 'archived', '00000000-0000-4000-8000-0000000000cc', '2026-11-29T12:00:00Z'),
      ('00000000-0000-4000-8000-00000000000d', 'active',   NULL,                                   '2026-11-29T13:00:00Z')
  `)
})

afterAll(async () => {
  await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`)
  await pool.end()
})

afterEach(() => {
  delete process.env.KORE_KB_ID
  delete process.env.KORE_INDEX_VERSION_ID
})

describe('CHAT-SCOPE-001 对话默认检索范围', () => {
  it('只取活跃且带当前索引指针的库，并按最近更新排序', async () => {
    const scope = await resolveActiveKbScope(pool, SCHEMA)

    expect(scope).toEqual({
      kbIds: ['00000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000a'],
      indexVersions: ['00000000-0000-4000-8000-0000000000bb', '00000000-0000-4000-8000-0000000000aa']
    })
  })

  it('没有符合条件的库时返回 null，由调用方保留常量兜底', async () => {
    const empty = `chat_scope_empty_${randomUUID().replace(/-/g, '')}`
    await pool.query(`CREATE SCHEMA ${empty}`)
    try {
      await pool.query(`
        CREATE TABLE ${empty}.knowledge_bases (
          id uuid PRIMARY KEY,
          status varchar(20) NOT NULL,
          current_index_version_id uuid,
          updated_at timestamptz NOT NULL
        )
      `)

      expect(await resolveActiveKbScope(pool, empty)).toBeNull()
    } finally {
      await pool.query(`DROP SCHEMA IF EXISTS ${empty} CASCADE`)
    }
  })

  it('只设置一个库/索引版本环境变量时拒绝启动，避免半配置错配', () => {
    process.env.KORE_KB_ID = '00000000-0000-4000-8000-000000000001'

    expect(() => createChatModule()).toThrow('必须同时设置')
  })
})
