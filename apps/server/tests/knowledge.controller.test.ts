import { describe, expect, it, vi } from 'vitest'
import { KnowledgeController } from '../src/modules/knowledge/knowledge.controller.js'
import type { KnowledgeService } from '../src/modules/knowledge/knowledge.service.js'
import { KnowledgeBuildInProgressError } from '../src/modules/knowledge/internal/knowledge.errors.js'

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

    // 新建版本是整库重建：带 documentIds 会被拒绝，避免新版本只含部分文档
    const labelWithDocs = await spied.buildIndex('kb-1', {
      label: 'v2',
      documentIds: ['11111111-1111-4111-8111-111111111111']
    } as never)
    expect(labelWithDocs.status).toBe(400)
    expect((labelWithDocs.body as { message: string }).message).toContain('整库')

    const emptyLabel = await spied.buildIndex('kb-1', { label: '   ' } as never)
    expect(emptyLabel.status).toBe(400)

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

  it('同一知识库已有构建时返回 409 BUILD_IN_PROGRESS', async () => {
    const buildIndex = vi.fn(async () => {
      throw new KnowledgeBuildInProgressError()
    })
    const spied = new KnowledgeController({ buildIndex } as unknown as KnowledgeService)
    const res = await spied.buildIndex('11111111-1111-4111-8111-111111111111', {})

    expect(res.status).toBe(409)
    expect((res.body as { code: string }).code).toBe('BUILD_IN_PROGRESS')
  })

  it('检索词超过 500 字符返回 400', async () => {
    const search = vi.fn()
    const spied = new KnowledgeController({ search } as unknown as KnowledgeService)
    const res = await spied.search('kb-1', { query: '温'.repeat(501) })
    expect(res.status).toBe(400)
    expect((res.body as { message: string }).message).toContain('500')
    expect(search).not.toHaveBeenCalled()
  })

  it('命中测试把 rewrite 透传给 service；非布尔值入口拒绝', async () => {
    const search = vi.fn(async () => ({ query: '温控', hits: [], debug: null }))
    const spied = new KnowledgeController({ search } as unknown as KnowledgeService)

    await spied.search('kb-1', { query: '温控', rewrite: false })
    expect(search).toHaveBeenCalledWith('kb-1', '温控', undefined, false)

    const bad = await spied.search('kb-1', { query: '温控', rewrite: 'no' as never })
    expect(bad.status).toBe(400)
    expect(search).toHaveBeenCalledTimes(1)
  })

  it('文档名超过 255 字符返回 400', async () => {
    const uploaded = await controller.uploadDocument('kb-1', `${'x'.repeat(252)}.pdf`, Buffer.alloc(16))
    expect(uploaded.status).toBe(400)
    expect((uploaded.body as { message: string }).message).toContain('255')
  })

  it('空文件 / 超 50MB / 不支持的扩展名在入口拒绝，不进入写库', async () => {
    const uploadDocument = vi.fn()
    const spied = new KnowledgeController({ uploadDocument } as unknown as KnowledgeService)

    const empty = await spied.uploadDocument('kb-1', 'a.pdf', Buffer.alloc(0))
    expect(empty.status).toBe(400)

    const tooBig = await spied.uploadDocument('kb-1', 'a.pdf', Buffer.alloc(50 * 1024 * 1024 + 1))
    expect(tooBig.status).toBe(413)
    expect((tooBig.body as { message: string }).message).toContain('50MB')

    const badExt = await spied.uploadDocument('kb-1', 'a.exe', Buffer.alloc(16))
    expect(badExt.status).toBe(415)

    expect(uploadDocument).not.toHaveBeenCalled()
  })
})
