import { describe, expect, it, vi } from 'vitest'
import { KnowledgeController } from '../src/modules/knowledge/knowledge.controller.js'
import { KnowledgeNotFoundError } from '../src/modules/knowledge/knowledge.service.js'
import type { KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'

const DOC = '00000000-0000-4000-8000-000000000001'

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
})
