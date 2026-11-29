import { describe, expect, it, vi } from 'vitest'
import { KnowledgeController } from '../src/modules/knowledge/knowledge.controller.js'
import type { KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'

const controller = new KnowledgeController({} as KnowledgeService)

describe('KNOWLEDGE-INPUT-001 知识库 / 文档名称长度边界', () => {
  it('知识库名超过 100 字符返回 400，不进入写库', async () => {
    const created = await controller.createKb({ name: 'x'.repeat(101) })
    expect(created.status).toBe(400)
    expect((created.body as { message: string }).message).toContain('100')

    const renamed = await controller.updateKb('kb-1', { name: 'x'.repeat(101) })
    expect(renamed.status).toBe(400)
  })

  it('知识库描述超过 500 字符返回 400', async () => {
    const tooLong = await controller.createKb({ name: '库', description: 'x'.repeat(501) })
    expect(tooLong.status).toBe(400)
    expect((tooLong.body as { message: string }).message).toContain('500')

    const patched = await controller.updateKb('kb-1', { description: 'x'.repeat(501) })
    expect(patched.status).toBe(400)
  })

  it('空白描述归一为 null 后交给 service', async () => {
    const updateKnowledgeBase = vi.fn(async () => ({ id: 'kb-1' }))
    const spied = new KnowledgeController({ updateKnowledgeBase } as unknown as KnowledgeService)
    await spied.updateKb('kb-1', { description: '   ' })
    expect(updateKnowledgeBase).toHaveBeenCalledWith('kb-1', { description: null })
  })

  it('描述不是字符串时入口返回 400，不把 TypeError 漏成 500', async () => {
    const createKnowledgeBase = vi.fn()
    const updateKnowledgeBase = vi.fn()
    const spied = new KnowledgeController({ createKnowledgeBase, updateKnowledgeBase } as unknown as KnowledgeService)

    const created = await spied.createKb({ name: '库', description: 123 as never })
    expect(created.status).toBe(400)
    expect((created.body as { message: string }).message).toContain('字符串')
    expect(createKnowledgeBase).not.toHaveBeenCalled()

    const updated = await spied.updateKb('kb-1', { description: 123 as never })
    expect(updated.status).toBe(400)
    expect((updated.body as { message: string }).message).toContain('字符串')
    expect(updateKnowledgeBase).not.toHaveBeenCalled()
  })

  it('PATCH 空对象返回 400，不调用 service', async () => {
    const updateKnowledgeBase = vi.fn()
    const spied = new KnowledgeController({ updateKnowledgeBase } as unknown as KnowledgeService)
    const res = await spied.updateKb('kb-1', {})
    expect(res.status).toBe(400)
    expect((res.body as { message: string }).message).toContain('没有可更新的字段')
    expect(updateKnowledgeBase).not.toHaveBeenCalled()
  })

  it('documentIds 非数组 / 含非法 UUID / 超量时返回 400，不触发全库重建', async () => {
    const buildIndex = vi.fn()
    const spied = new KnowledgeController({ buildIndex } as unknown as KnowledgeService)

    const notArray = await spied.buildIndex('kb-1', { documentIds: 'doc-1' as never })
    expect(notArray.status).toBe(400)
    expect((notArray.body as { message: string }).message).toContain('数组')

    const badId = await spied.buildIndex('kb-1', { documentIds: ['not-a-uuid'] })
    expect(badId.status).toBe(400)
    expect((badId.body as { message: string }).message).toContain('非法')

    const tooMany = await spied.buildIndex('kb-1', {
      documentIds: Array.from({ length: 501 }, () => '11111111-1111-4111-8111-111111111111'),
    })
    expect(tooMany.status).toBe(400)
    expect(buildIndex).not.toHaveBeenCalled()
  })

  it('检索词超过 500 字符返回 400', async () => {
    const search = vi.fn()
    const spied = new KnowledgeController({ search } as unknown as KnowledgeService)
    const res = await spied.search('kb-1', { query: '温'.repeat(501) })
    expect(res.status).toBe(400)
    expect((res.body as { message: string }).message).toContain('500')
    expect(search).not.toHaveBeenCalled()
  })

  it('文档名超过 255 字符返回 400', async () => {
    const uploaded = await controller.uploadDocument('kb-1', {
      name: `${'x'.repeat(252)}.pdf`,
      sizeBytes: 1024,
    })
    expect(uploaded.status).toBe(400)
    expect((uploaded.body as { message: string }).message).toContain('255')
  })

  it('文档大小超过 50MB、负数或非数字时返回 400，不进入写库', async () => {
    const uploadDocument = vi.fn()
    const spied = new KnowledgeController({ uploadDocument } as unknown as KnowledgeService)

    const tooBig = await spied.uploadDocument('kb-1', { name: 'a.pdf', sizeBytes: 50 * 1024 * 1024 + 1 })
    expect(tooBig.status).toBe(400)
    expect((tooBig.body as { message: string }).message).toContain('50MB')

    const negative = await spied.uploadDocument('kb-1', { name: 'a.pdf', sizeBytes: -1 })
    expect(negative.status).toBe(400)

    const notNumber = await spied.uploadDocument('kb-1', { name: 'a.pdf', sizeBytes: '1' as never })
    expect(notNumber.status).toBe(400)

    expect(uploadDocument).not.toHaveBeenCalled()
  })
})
