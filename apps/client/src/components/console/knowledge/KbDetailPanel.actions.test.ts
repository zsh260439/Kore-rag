// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
  api,
  stats,
  document,
  document2,
  mountPanel,
  buttonByText,
  pickFile,
  resetApi
} from './KbDetailPanel.test-harness'

describe('KBDETAIL 上传/多选/批量操作', () => {
  beforeEach(resetApi)

describe('KBDETAIL-001 上传文档', () => {
  it('失败时保留弹窗并提示，不刷新详情', async () => {
    api.uploadDocument.mockResolvedValue({
      ok: false,
      status: 500,
      code: 'PROVIDER_ERROR',
      message: '内部错误',
    })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '添加文档').trigger('click')
    await pickFile(wrapper)
    await buttonByText(wrapper, '上传').trigger('click')
    await flushPromises()

    expect(api.uploadDocument).toHaveBeenCalledWith('kb-1', expect.any(File))
    expect(api.fetchKbDetail).toHaveBeenCalledTimes(1)
    expect(api.push).toHaveBeenCalledWith('操作失败：内部错误')
    expect(wrapper.findAll('button').some((item) => item.text().includes('上传'))).toBe(true)
  })

  it('成功后关闭弹窗并重新拉取详情', async () => {
    api.uploadDocument.mockResolvedValue({
      ok: true,
      document: { ...document, id: 'doc-2', name: 'a.pdf' },
      indexing: {
        status: 'indexed',
        chunks: 4,
        embeddedChunks: 4,
        embeddingError: null,
        blockTypes: ['paragraph'],
        sourceKind: 'spec',
        reason: null,
      },
    })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '添加文档').trigger('click')
    await pickFile(wrapper)
    await buttonByText(wrapper, '上传').trigger('click')
    await flushPromises()

    expect(api.fetchKbDetail).toHaveBeenCalledTimes(2)
    expect(api.push).toHaveBeenCalledWith('已上传并切分 4 块，向量已生成')
    expect(wrapper.findAll('button').some((item) => item.text().includes('上传'))).toBe(false)
  })
})

describe('KBDETAIL-004 多选与索引配置入口', () => {
  it('行内多选后批量重建只提交选中的文档', async () => {
    api.fetchKbDetail.mockResolvedValue({ ok: true, stats, documents: [document, document2] })
    api.buildKbIndex.mockResolvedValue({
      ok: true,
      indexVersionId: 'iv-1',
      label: 'v1',
      documentCount: 2,
      chunkCount: 3,
      status: 'ready',
      failedDocuments: [],
    })
    const wrapper = mountPanel()
    await flushPromises()

    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    await checkboxes[1].setValue(true)
    expect(wrapper.text()).toContain('已选 1 项')

    await buttonByText(wrapper, '批量重建').trigger('click')
    await flushPromises()

    expect(api.buildKbIndex).toHaveBeenCalledWith('kb-1', { documentIds: ['doc-1'] })
  })

  it('表头全选勾选当前筛选结果，再次点击清空', async () => {
    api.fetchKbDetail.mockResolvedValue({ ok: true, stats, documents: [document, document2] })
    const wrapper = mountPanel()
    await flushPromises()

    const header = wrapper.findAll('input[type="checkbox"]')[0]
    await header.setValue(true)
    expect(wrapper.text()).toContain('已选 2 项')

    await header.setValue(false)
    expect(wrapper.text()).not.toContain('已选')
  })

  it('检索参数按钮打开当前版本 manifest，不再禁用', async () => {
    api.fetchKbDetail.mockResolvedValue({
      ok: true,
      stats: {
        ...stats,
        currentIndexVersionId: 'iv-2',
        indexVersions: [
          {
            id: 'iv-2',
            label: 'v2',
            createdAt: '2026-11-26T10:00:00.000Z',
            documentCount: 1,
            chunkCount: 2,
            status: 'ready',
            manifest: {
              parser: '按扩展名匹配',
              chunkStrategy: 'heading_recursive',
              chunkSize: 1400,
              chunkOverlap: 0,
              embeddingModel: 'Qwen/Qwen3-Embedding-0.6B',
              embeddingDimensions: 1024,
              distanceMetric: 'cosine',
            },
          },
        ],
      },
      documents: [document],
    })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '检索参数').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('索引配置')
    expect(wrapper.text()).toContain('heading_recursive')
    expect(wrapper.text()).toContain('Qwen/Qwen3-Embedding-0.6B · 1024')
  })
})

describe('KBDETAIL-005 批量删除', () => {
  async function openBulkRemove(wrapper: ReturnType<typeof mountPanel>) {
    await wrapper.findAll('input[type="checkbox"]')[0].setValue(true)
    const buttons = wrapper.findAll('button').filter((item) => item.text().trim() === '移入回收站')
    await buttons[0].trigger('click')
    await flushPromises()
    const confirm = wrapper.findAll('button').filter((item) => item.text().trim() === '移入回收站').at(-1)
    if (confirm === undefined) throw new Error('未找到批量删除确认按钮')
    return confirm
  }

  it('批量删除逐份调用接口并提示总数', async () => {
    api.fetchKbDetail.mockResolvedValue({ ok: true, stats, documents: [document, document2] })
    api.deleteDocument.mockResolvedValue({ ok: true, documentId: 'doc-1', deleted: true })
    const wrapper = mountPanel()
    await flushPromises()

    const confirm = await openBulkRemove(wrapper)
    await confirm.trigger('click')
    await flushPromises()

    expect(api.deleteDocument).toHaveBeenCalledTimes(2)
    expect(api.push).toHaveBeenCalledWith('已移入回收站 2 份文档')
  })

  it('批量删除部分失败时如实提示失败数量', async () => {
    api.fetchKbDetail.mockResolvedValue({ ok: true, stats, documents: [document, document2] })
    api.deleteDocument
      .mockResolvedValueOnce({ ok: true, documentId: 'doc-1', deleted: true })
      .mockResolvedValueOnce({ ok: false, status: 404, code: 'NOT_FOUND', message: '文档不存在' })
    const wrapper = mountPanel()
    await flushPromises()

    const confirm = await openBulkRemove(wrapper)
    await confirm.trigger('click')
    await flushPromises()

    expect(api.push).toHaveBeenCalledWith('1 份已移入回收站，1 份失败：文档不存在')
    // 失败项保留选中态，方便直接重试
    expect(wrapper.text()).toContain('已选 1 项')
  })
})

describe('KBDETAIL-006 页头按钮闭环', () => {
  it('返回按钮通知父层回到列表', async () => {
    const wrapper = mountPanel()
    await flushPromises()

    await wrapper.get('[aria-label="返回知识库列表"]').trigger('click')

    expect(wrapper.emitted('back')).toHaveLength(1)
  })

  it('知识库级重建按 v{n} 新建版本并回读文档列表', async () => {
    api.fetchKbDetail.mockResolvedValue({
      ok: true,
      stats: {
        ...stats,
        indexVersions: [
          {
            id: 'iv-1',
            label: 'v1',
            createdAt: '2026-11-26T10:00:00.000Z',
            documentCount: 1,
            chunkCount: 2,
            status: 'ready',
          },
        ],
      },
      documents: [document],
    })
    api.buildKbIndex.mockResolvedValue({
      ok: true,
      indexVersionId: 'iv-2',
      label: 'v2',
      documentCount: 1,
      chunkCount: 2,
      status: 'ready',
      failedDocuments: [],
    })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '重建索引').trigger('click')
    await flushPromises()

    expect(api.buildKbIndex).toHaveBeenCalledWith('kb-1', { label: 'v2' })
    expect(api.fetchKbDetail).toHaveBeenCalledTimes(2)
  })
})

describe('KBDETAIL-007 三列真实字段', () => {
  it('分块 / 字数 / 来源读接口字段，不再展示没有来源的「近 7 天命中」', async () => {
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('分块')
    expect(wrapper.text()).toContain('字数')
    expect(wrapper.text()).toContain('来源')
    expect(wrapper.text()).toContain('1,200')
    expect(wrapper.text()).toContain('PDF（可复制）')
    expect(wrapper.get('.doc-head').text()).not.toContain('近 7 天命中')
  })
})
})
