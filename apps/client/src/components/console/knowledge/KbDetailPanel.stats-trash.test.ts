// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
  api,
  stats,
  document,
  mountPanel,
  buttonByText,
  resetApi
} from './KbDetailPanel.test-harness'

describe('KBDETAIL 统计与回收站', () => {
  beforeEach(resetApi)

describe('KBDETAIL-002 统计缺失', () => {
  it('页签计数显示「—」而不是 0', async () => {
    api.fetchKbDetail.mockResolvedValue({ ok: false, stats: null, documents: [] })
    const wrapper = mountPanel()
    await flushPromises()

    const tabs = wrapper.findAll('.tab').map((item) => item.text().replace(/\s+/g, ''))
    expect(tabs).toEqual(['全部—', '就绪—', '处理中—', '失败—'])
  })

  it('详情请求未返回时显示加载态', async () => {
    let resolveDetail: (value: unknown) => void = () => undefined
    api.fetchKbDetail.mockReturnValue(
      new Promise((resolve) => {
        resolveDetail = resolve
      }),
    )
    const wrapper = mountPanel()
    await Promise.resolve()

    expect(wrapper.text()).toContain('正在加载文档')

    resolveDetail({ ok: true, stats, documents: [document] })
    await flushPromises()
    expect(wrapper.text()).not.toContain('正在加载文档')
  })

  it('详情失败时显示失败提示，不误报没有匹配文档', async () => {
    api.fetchKbDetail.mockResolvedValue({ ok: false, stats: null, documents: [] })
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('部分数据加载失败')
    expect(wrapper.text()).not.toContain('没有匹配的文档')
  })

  it('文档列表为空时显示无匹配空态，不显示加载失败', async () => {
    api.fetchKbDetail.mockResolvedValue({ ok: true, stats, documents: [] })
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('没有匹配的文档')
    expect(wrapper.text()).not.toContain('部分数据加载失败')
  })

  it('详情失败后点击重试会重新请求并恢复', async () => {
    api.fetchKbDetail
      .mockResolvedValueOnce({ ok: false, stats: null, documents: [] })
      .mockResolvedValueOnce({ ok: true, stats, documents: [document] })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '重试').trigger('click')
    await flushPromises()

    expect(api.fetchKbDetail).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('手册.pdf')
  })

  it('平均分块不由前端计算', async () => {
    api.fetchKbDetail.mockResolvedValue({
      ok: true,
      stats: { ...stats, documentCount: 3, chunkCount: 10, documents: { ...stats.documents, indexed: 2 } },
      documents: [document],
    })
    const wrapper = mountPanel()
    await flushPromises()

    // 10 块 / 3 篇 = 3.33，但页面必须显示服务端算好的 2.5，而不是自己除
    expect(wrapper.text()).toContain('平均 2.5 块/文档')
    expect(wrapper.text()).not.toContain('平均 3.33 块/文档')
  })

  it('分块大小分布使用服务端桶，不在前端造数', async () => {
    api.fetchKbDetail.mockResolvedValue({ ok: true, stats, documents: [document] })
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('最小 100')
    expect(wrapper.text()).toContain('中位 400')
    expect(wrapper.text()).toContain('最大 700')
    expect(wrapper.text()).toContain('0–300')
    expect(wrapper.text()).not.toContain('暂无分布数据')
  })

  it('没有分块时分布卡显示空态，而不是全 0 柱子', async () => {
    api.fetchKbDetail.mockResolvedValue({
      ok: true,
      stats: { ...stats, chunkSize: null },
      documents: [document],
    })
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('暂无分布数据')
  })
})

describe('KBDETAIL-003 文档删除与回收站', () => {
  it('删除文档失败时保留确认框并提示，不刷新详情', async () => {
    api.deleteDocument.mockResolvedValue({
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      message: '文档不存在或已删除',
    })
    const wrapper = mountPanel()
    await flushPromises()

    await wrapper.find('[aria-label="删除 手册.pdf"]').trigger('click')
    await buttonByText(wrapper, '移入回收站').trigger('click')
    await flushPromises()

    expect(api.deleteDocument).toHaveBeenCalledWith('kb-1', 'doc-1')
    expect(api.push).toHaveBeenCalledWith('操作失败：文档不存在或已删除')
    expect(api.fetchKbDetail).toHaveBeenCalledTimes(1)
  })

  it('删除成功后刷新详情并提示', async () => {
    api.deleteDocument.mockResolvedValue({ ok: true, documentId: 'doc-1', deleted: true })
    const wrapper = mountPanel()
    await flushPromises()

    await wrapper.find('[aria-label="删除 手册.pdf"]').trigger('click')
    await buttonByText(wrapper, '移入回收站').trigger('click')
    await flushPromises()

    expect(api.fetchKbDetail).toHaveBeenCalledTimes(2)
    expect(api.push).toHaveBeenCalledWith('已移入回收站')
  })

  it('回收站展示真实删除时间，恢复后同时刷新详情与回收站', async () => {
    api.fetchKbTrash.mockResolvedValue({
      ok: true,
      documents: [
        {
          id: 'doc-9',
          knowledgeBaseId: 'kb-1',
          name: '旧规范.md',
          ext: 'md',
          status: 'indexed',
          chunkCount: 4,
          deletedAt: '2026-11-28T02:00:00.000Z',
        },
      ],
    })
    api.restoreDocument.mockResolvedValue({ ok: true, documentId: 'doc-9', restored: true })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '回收站').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('旧规范.md')
    expect(wrapper.text()).toContain('4 块')

    await buttonByText(wrapper, '恢复').trigger('click')
    await flushPromises()

    expect(api.restoreDocument).toHaveBeenCalledWith('kb-1', 'doc-9')
    expect(api.fetchKbTrash).toHaveBeenCalledTimes(2)
    expect(api.fetchKbDetail).toHaveBeenCalledTimes(2)
  })

  it('恢复失败时提示服务端原因，不刷新详情', async () => {
    api.fetchKbTrash.mockResolvedValue({
      ok: true,
      documents: [
        {
          id: 'doc-9',
          knowledgeBaseId: 'kb-1',
          name: '旧规范.md',
          ext: 'md',
          status: 'indexed',
          chunkCount: 4,
          deletedAt: '2026-11-28T02:00:00.000Z',
        },
      ],
    })
    api.restoreDocument.mockResolvedValue({
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      message: '回收站中不存在该文档',
    })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '回收站').trigger('click')
    await flushPromises()
    await buttonByText(wrapper, '恢复').trigger('click')
    await flushPromises()

    expect(api.push).toHaveBeenCalledWith('操作失败：回收站中不存在该文档')
    expect(api.fetchKbDetail).toHaveBeenCalledTimes(1)
  })

  it('回收站请求未返回时显示加载态，不提前显示空态', async () => {
    let resolveTrash: (value: unknown) => void = () => undefined
    api.fetchKbTrash.mockReturnValue(
      new Promise((resolve) => {
        resolveTrash = resolve
      }),
    )
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '回收站').trigger('click')
    await Promise.resolve()
    expect(wrapper.text()).toContain('正在加载回收站')
    expect(wrapper.text()).not.toContain('回收站为空')

    resolveTrash({ ok: true, documents: [] })
    await flushPromises()
    expect(wrapper.text()).not.toContain('正在加载回收站')
  })

  it('回收站加载失败时显示失败与重试，不误报空态', async () => {
    api.fetchKbTrash.mockResolvedValue({ ok: false, documents: [] })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '回收站').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('回收站加载失败')
    expect(wrapper.text()).not.toContain('回收站为空')
  })

  it('回收站为空时显示空态，不显示失败', async () => {
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '回收站').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('回收站为空')
    expect(wrapper.text()).not.toContain('回收站加载失败')
  })

  it('回收站失败后点击重试会重新请求并恢复', async () => {
    api.fetchKbTrash
      .mockResolvedValueOnce({ ok: false, documents: [] })
      .mockResolvedValueOnce({ ok: true, documents: [] })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '回收站').trigger('click')
    await flushPromises()
    await buttonByText(wrapper, '重试').trigger('click')
    await flushPromises()

    expect(api.fetchKbTrash).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('回收站为空')
    expect(wrapper.text()).not.toContain('回收站加载失败')
  })
})
})
