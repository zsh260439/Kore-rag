// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import {
  api,
  stats,
  document,
  document2,
  mountPanel,
  buttonByText,
  resetApi
} from './KbDetailPanel.test-harness'
import KbDetailPanel from './KbDetailPanel.vue'

describe('KBDETAIL 命中测试与深链', () => {
  beforeEach(resetApi)

describe('KBDETAIL-004 命中测试与单文档重建', () => {
  it('命中测试展示真实分数与片段，未命中不伪造结果', async () => {
    api.searchKb.mockResolvedValue({
      ok: true,
      query: '温控',
      hits: [
        {
          chunkId: 'c-1',
          documentId: 'doc-1',
          documentName: '手册.pdf',
          section: '温控',
          page: 3,
          content: '冷藏车厢温度应保持在 2-8 摄氏度',
          bm25Score: 0.75,
          score: 87.5,
          scoreDetail: { bm25: 0.75, vector: 0.702, rrf: 0.0344, ce: null },
          sectionPath: '温控',
          kept: true,
        },
      ],
      debug: {
        candidateCount: 120,
        recalled: 97,
        kept: 1,
        drops: { low_score: 0, duplicate: 23, budget: 87 },
        ms: 1900,
      },
    })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '命中测试').trigger('click')
    await wrapper.find('[aria-label="命中测试检索词"]').setValue('温控')
    await buttonByText(wrapper, '检索').trigger('click')
    await flushPromises()

    expect(api.searchKb).toHaveBeenCalledWith('kb-1', { query: '温控', rewrite: true })
    expect(wrapper.text()).toContain('BM25 0.7500')
    expect(wrapper.text()).toContain('向量 0.7020')
    expect(wrapper.text()).toContain('RRF 0.0344')
    expect(wrapper.text()).toContain('候选')
    expect(wrapper.text()).toContain('120')
    expect(wrapper.text()).toContain('1900 ms')
    expect(wrapper.text()).toContain('重复 23')
    expect(wrapper.text()).toContain('冷藏车厢温度应保持在 2-8 摄氏度')
  })

  it('命中测试未接入时透传服务端原因，不显示空成功', async () => {
    api.searchKb.mockResolvedValue({
      ok: false,
      status: 501,
      code: 'INDEX_BUILD_PENDING',
      message: '检索端口未接入',
    })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '命中测试').trigger('click')
    await wrapper.find('[aria-label="命中测试检索词"]').setValue('温控')
    await buttonByText(wrapper, '检索').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('检索未开放：检索端口未接入')
  })

  it('关闭 LLM 改写后检索请求透传 rewrite=false', async () => {
    api.searchKb.mockResolvedValue({ ok: true, query: '温控', hits: [], debug: null })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '命中测试').trigger('click')
    await wrapper.find('[aria-label="命中测试检索词"]').setValue('温控')
    await wrapper.find('[aria-label="LLM 改写"]').setValue(false)
    await buttonByText(wrapper, '检索').trigger('click')
    await flushPromises()

    expect(api.searchKb).toHaveBeenCalledWith('kb-1', { query: '温控', rewrite: false })
  })

  it('命中结果可以跳进文档并定位到该 chunk', async () => {
    api.searchKb.mockResolvedValue({
      ok: true,
      query: '温控',
      hits: [
        {
          chunkId: 'c-1',
          documentId: 'doc-1',
          documentName: '手册.pdf',
          section: '温控',
          page: 3,
          content: '冷藏车厢温度应保持在 2-8 摄氏度',
          bm25Score: 0.75,
          score: 87.5,
          scoreDetail: { bm25: 0.75, vector: 0.702, rrf: 0.0344, ce: null },
          kept: true,
        },
      ],
      debug: null,
    })
    const sheet = {
      props: ['focus'],
      template: '<div data-sheet :data-focus="focus?.chunkId ?? \'\'" />',
    }
    const wrapper = mount(KbDetailPanel, {
      props: { kbId: 'kb-1' },
      global: { stubs: { DocumentDetailSheet: sheet } },
    })
    await flushPromises()

    await buttonByText(wrapper, '命中测试').trigger('click')
    await wrapper.find('[aria-label="命中测试检索词"]').setValue('温控')
    await buttonByText(wrapper, '检索').trigger('click')
    await flushPromises()
    await buttonByText(wrapper, '查看文档').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-sheet]').attributes('data-focus')).toBe('c-1')
  })

  it('关键词兜底时分数显示「—」和真实 BM25，不补 0', async () => {
    api.searchKb.mockResolvedValue({
      ok: true,
      query: '温控',
      hits: [
        {
          chunkId: 'c-1',
          documentId: 'doc-1',
          documentName: '手册.pdf',
          section: '温控',
          page: 3,
          content: '冷藏车厢温度应保持在 2-8 摄氏度',
          bm25Score: 0.75,
        },
      ],
      debug: null,
    })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '命中测试').trigger('click')
    await wrapper.find('[aria-label="命中测试检索词"]').setValue('温控')
    await buttonByText(wrapper, '检索').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('BM25 0.7500')
    expect(wrapper.text()).toContain('当前走关键词通道兜底')
    expect(wrapper.find('.hit-score').text()).toBe('—')
  })

  it('LLM 改写关闭后重新挂载仍保持关闭', async () => {
    api.searchKb.mockResolvedValue({ ok: true, query: '温控', hits: [], debug: null })
    const first = mountPanel()
    await flushPromises()
    await buttonByText(first, '命中测试').trigger('click')
    await first.find('[aria-label="LLM 改写"]').setValue(false)
    first.unmount()

    const second = mountPanel()
    await flushPromises()
    await buttonByText(second, '命中测试').trigger('click')
    expect((second.find('[aria-label="LLM 改写"]').element as HTMLInputElement).checked).toBe(false)
  })

  it('单文档重建只提交该文档 ID', async () => {
    api.buildKbIndex.mockResolvedValue({
      ok: true,
      indexVersionId: 'iv-1',
      label: 'kore-v1',
      documentCount: 1,
      chunkCount: 2,
      status: 'ready',
    })
    const wrapper = mountPanel()
    await flushPromises()

    await wrapper.find('[aria-label="重建 手册.pdf 索引"]').trigger('click')
    await flushPromises()

    expect(api.buildKbIndex).toHaveBeenCalledWith('kb-1', { documentIds: ['doc-1'] })
    expect(api.push).toHaveBeenCalledWith('索引 kore-v1 已构建：1 个文档 / 2 个分块')
    expect(api.fetchKbDetail).toHaveBeenCalledTimes(2)
  })

  it('单文档重建未完成时不刷新详情，避免误报已索引', async () => {
    api.buildKbIndex.mockResolvedValue({
      ok: true,
      indexVersionId: 'iv-1',
      label: 'kore-v1',
      documentCount: 1,
      chunkCount: 2,
      status: 'failed',
    })
    const wrapper = mountPanel()
    await flushPromises()

    await wrapper.find('[aria-label="重建 手册.pdf 索引"]').trigger('click')
    await flushPromises()

    expect(api.push).toHaveBeenCalledWith('索引 kore-v1 构建未完成：1 个文档 / 2 个分块')
    expect(api.fetchKbDetail).toHaveBeenCalledTimes(1)
  })
})

describe('KBDETAIL-003 链路追踪深链', () => {
  const sheetStub = {
    props: ['kbId', 'document', 'focus'],
    template: '<div data-sheet :data-doc="document.id" />',
  }

  const statsWithVersion = (id: string, label: string) => ({
    ...stats,
    currentIndexVersionId: id,
    indexVersions: [
      {
        id,
        label,
        createdAt: '2026-11-20T00:00:00.000Z',
        documentCount: 1,
        chunkCount: 2,
        status: 'ready',
        manifest: null,
      },
    ],
  })

  it('组件已挂载后再次收到 initialDocumentId 也会打开该文档', async () => {
    const wrapper = mount(KbDetailPanel, {
      props: { kbId: 'kb-1' },
      global: { stubs: { DocumentDetailSheet: sheetStub } },
    })
    await flushPromises()
    expect(wrapper.find('[data-sheet]').exists()).toBe(false)

    await wrapper.setProps({ initialDocumentId: 'doc-1' })
    await flushPromises()

    expect(wrapper.get('[data-sheet]').attributes('data-doc')).toBe('doc-1')
  })

  it('深链 focus 只消费一次，关掉详情后重开同一文档不再带 focus', async () => {
    const focusStub = {
      props: ['kbId', 'document', 'focus'],
      template: '<div data-sheet :data-focus="focus ? focus.chunkId : \'\'" />',
    }
    const wrapper = mount(KbDetailPanel, {
      props: {
        kbId: 'kb-1',
        initialDocumentId: 'doc-1',
        focus: { chunkId: 'c1', page: 2, section: '温控' },
      },
      global: { stubs: { DocumentDetailSheet: focusStub } },
    })
    await flushPromises()
    expect(wrapper.get('[data-sheet]').attributes('data-focus')).toBe('c1')

    wrapper.findComponent(focusStub).vm.$emit('close')
    await flushPromises()
    await wrapper.get('[aria-label="打开文档 手册.pdf"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-sheet]').attributes('data-focus')).toBe('')
  })

  it('新深链到达另一份文档时重新启用 focus', async () => {
    api.fetchKbDetail.mockResolvedValue({
      ok: true,
      stats,
      documents: [document, { ...document, id: 'doc-2', name: '手册二.pdf' }],
    })
    const focusStub = {
      props: ['kbId', 'document', 'focus'],
      template: '<div data-sheet :data-doc="document.id" :data-focus="focus ? focus.chunkId : \'\'" />',
    }
    const wrapper = mount(KbDetailPanel, {
      props: {
        kbId: 'kb-1',
        initialDocumentId: 'doc-1',
        focus: { chunkId: 'c1', page: null, section: null },
      },
      global: { stubs: { DocumentDetailSheet: focusStub } },
    })
    await flushPromises()
    expect(wrapper.get('[data-sheet]').attributes('data-focus')).toBe('c1')

    wrapper.findComponent(focusStub).vm.$emit('close')
    await flushPromises()

    await wrapper.setProps({
      initialDocumentId: 'doc-2',
      focus: { chunkId: 'c9', page: null, section: null },
    })
    await flushPromises()

    expect(wrapper.get('[data-sheet]').attributes('data-doc')).toBe('doc-2')
    expect(wrapper.get('[data-sheet]').attributes('data-focus')).toBe('c9')
  })

  it('用户关掉深链文档后，删除触发的刷新不再把它弹回来', async () => {
    api.deleteDocument.mockResolvedValue({ ok: true })
    const wrapper = mount(KbDetailPanel, {
      props: { kbId: 'kb-1', initialDocumentId: 'doc-1' },
      global: { stubs: { DocumentDetailSheet: sheetStub } },
    })
    await flushPromises()
    expect(wrapper.get('[data-sheet]').attributes('data-doc')).toBe('doc-1')

    wrapper.findComponent(sheetStub).vm.$emit('close')
    await flushPromises()
    expect(wrapper.find('[data-sheet]').exists()).toBe(false)

    await wrapper.get('[title="移入回收站"]').trigger('click')
    await flushPromises()
    await buttonByText(wrapper, '移入回收站').trigger('click')
    await flushPromises()

    expect(api.deleteDocument).toHaveBeenCalledWith('kb-1', 'doc-1')
    expect(api.fetchKbDetail).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-sheet]').exists()).toBe(false)
  })

  it('弹层里新建版本后，页头版本徽标立即更新，不需要重新进库', async () => {
    api.fetchKbDetail
      .mockResolvedValueOnce({ ok: true, stats: statsWithVersion('iv1', 'v1'), documents: [document] })
      .mockResolvedValue({ ok: true, stats: statsWithVersion('iv2', 'v2'), documents: [document] })
    const wrapper = mount(KbDetailPanel, {
      props: { kbId: 'kb-1', initialDocumentId: 'doc-1' },
      global: { stubs: { DocumentDetailSheet: sheetStub } },
    })
    await flushPromises()
    expect(wrapper.text()).toContain('v1')

    wrapper.findComponent(sheetStub).vm.$emit('versionsChanged')
    await flushPromises()

    expect(wrapper.text()).toContain('v2')
    expect(api.fetchKbDetail).toHaveBeenCalledTimes(2)
  })

  it('文档处于待切分或处理中时，页头显示重建进度并自动刷新', async () => {
    api.fetchKbDetail.mockResolvedValue({
      ok: true,
      stats,
      documents: [
        { ...document, status: 'pending' },
        { ...document2, status: 'processing' },
      ],
    })
    const wrapper = mount(KbDetailPanel, { props: { kbId: 'kb-1' } })
    await flushPromises()

    expect(wrapper.text()).toContain('正在重建')
    expect(wrapper.text()).toContain('1 篇待切分')
    expect(wrapper.text()).toContain('1 篇处理中')
    expect(wrapper.text()).toContain('待切分')

    wrapper.unmount()
  })

  it('重建轮询每 2 秒回读一次，切完自动停止', async () => {
    vi.useFakeTimers()
    try {
      api.fetchKbDetail
        .mockResolvedValueOnce({
          ok: true,
          stats,
          documents: [{ ...document, status: 'pending' }],
        })
        .mockResolvedValue({ ok: true, stats, documents: [document] })
      const wrapper = mount(KbDetailPanel, { props: { kbId: 'kb-1' } })
      await vi.advanceTimersByTimeAsync(0)
      expect(api.fetchKbDetail).toHaveBeenCalledTimes(1)
      expect(wrapper.text()).toContain('1 篇待切分')

      await vi.advanceTimersByTimeAsync(2000)

      expect(api.fetchKbDetail).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).not.toContain('篇待切分')

      // 没有待切分/处理中后，定时器必须停掉，不能继续空转
      await vi.advanceTimersByTimeAsync(5000)
      expect(api.fetchKbDetail).toHaveBeenCalledTimes(2)
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('再次进入同一知识库直接用上次快照渲染，不重新请求也不闪加载态', async () => {
    const first = mount(KbDetailPanel, { props: { kbId: 'kb-1' } })
    await flushPromises()
    expect(api.fetchKbDetail).toHaveBeenCalledTimes(1)
    first.unmount()

    const second = mount(KbDetailPanel, { props: { kbId: 'kb-1' } })
    await flushPromises()

    expect(api.fetchKbDetail).toHaveBeenCalledTimes(1)
    expect(second.text()).toContain('手册.pdf')
    expect(second.text()).not.toContain('正在加载文档')
    second.unmount()
  })
})
})
