import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Pool } from 'pg'
import { KnowledgeController } from '../src/modules/knowledge/knowledge.controller.js'
import { KnowledgeNotFoundError, KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'
import { createPgPool } from '../src/modules/retrieval/pg/pg-connection.js'
import { DEFAULT_PG_URL } from '../src/modules/retrieval/pg/kore-constants.js'

const DOC = '00000000-0000-4000-8000-000000000001'
const DELETED_DOC = '00000000-0000-4000-8000-000000000002'
const SCHEMA = `knowledge_location_${randomUUID().replace(/-/g, '')}`

let pool: Pool

beforeAll(async () => {
  pool = createPgPool(process.env.KORE_PG_URL ?? DEFAULT_PG_URL)
  await pool.query(`CREATE SCHEMA ${SCHEMA}`)
  await pool.query(`
    CREATE TABLE ${SCHEMA}.knowledge_documents (
      id uuid PRIMARY KEY,
      knowledge_base_id uuid NOT NULL,
      deleted_at timestamptz
    )
  `)
  await pool.query(
    `INSERT INTO ${SCHEMA}.knowledge_documents (id, knowledge_base_id, deleted_at) VALUES
       ($1, '00000000-0000-4000-8000-0000000000aa', NULL),
       ($2, '00000000-0000-4000-8000-0000000000aa', now())`,
    [DOC, DELETED_DOC]
  )
})

afterAll(async () => {
  await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`)
  await pool.end()
})

describe('KNOWLEDGE-DOC-LOCATION-001 按文档反查所属库', () => {
  it('合法文档 ID 返回真实 kbId', async () => {
    const documentLocation = vi.fn(async () => ({ kbId: 'kb-1', documentId: DOC }))
    const controller = new KnowledgeController({ documentLocation } as unknown as KnowledgeService)

    const res = await controller.documentLocation(DOC)

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true, kbId: 'kb-1', documentId: DOC })
    expect(documentLocation).toHaveBeenCalledWith(DOC)
  })

  it('非法 ID 在入口返回 400，不进入查询', async () => {
    const documentLocation = vi.fn()
    const controller = new KnowledgeController({ documentLocation } as unknown as KnowledgeService)

    const res = await controller.documentLocation('not-a-uuid')

    expect(res.status).toBe(400)
    expect(documentLocation).not.toHaveBeenCalled()
  })

  it('文档不存在映射 404，不落成 500', async () => {
    const documentLocation = vi.fn(async () => {
      throw new KnowledgeNotFoundError('文档不存在')
    })
    const controller = new KnowledgeController({ documentLocation } as unknown as KnowledgeService)

    const res = await controller.documentLocation(DOC)

    expect(res.status).toBe(404)
  })

  it('已删除文档按不存在处理', async () => {
    const service = new KnowledgeService({ pool, schema: SCHEMA })

    await expect(service.documentLocation(DOC)).resolves.toEqual({
      kbId: '00000000-0000-4000-8000-0000000000aa',
      documentId: DOC
    })
    await expect(service.documentLocation(DELETED_DOC)).rejects.toBeInstanceOf(KnowledgeNotFoundError)
  })
})
