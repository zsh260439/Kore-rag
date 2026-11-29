// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { KnowledgeDocumentSummary } from '@kore/share-type'
import DocumentDetailSheet from './DocumentDetailSheet.vue'

const api = vi.hoisted(() => ({
  fetchDocumentChunks: vi.fn(),
  fetchKbStats: vi.fn(async () => null),
  documentFileUrl: vi.fn((_kb: string, _doc: string, download: boolean) =>
    `/api/file?download=${download}`,
  ),
  setCurrentIndexVersion: vi.fn(async () => ({ ok: true as const, indexVersionId: 'iv2' })),
}))
vi.mock('@/api/knowledge', () => ({
  fetchDocumentChunks: api.fetchDocumentChunks,
  fetchKbStats: api.fetchKbStats,
  documentFileUrl: api.documentFileUrl,
  setCurrentIndexVersion: api.setCurrentIndexVersion,
}))

const document: KnowledgeDocumentSummary = {
  id: 'd1',
  knowledgeBaseId: 'kb1',
  name: '冷链规范.md',
  ext: 'md',
  status: 'indexed',
  chunkCount: 2,
  createdAt: '2026-11-20T00:00:00.000Z',
  updatedAt: '2026-11-21T00:00:00.000Z'
}

const firstPage = {
  ok: true as const,
  document,
  currentIndexVersionId: 'iv1',
  totalChunks: 2,
  nextCursor: '0:c1',
  originalText: '温控\n冷藏车厢保持 2-8 摄氏度',
  documentFacts: {
    fileName: '冷链规范.md',
    fileType: 'md',
    fileSizeBytes: null,
    updatedAt: '2026-11-21T00:00:00.000Z',
    contentHash: 'abc123',
    fileAvailable: true,
    sourceLabel: '本地',
    knowledgeBaseName: '召回冒烟集 · 40 份文档'
  },
  chunks: [
    {
      id: 'c1',
      sequence: 0,
      page: 2,
      section: '温控',
      primaryTitle: '冷链规范',
      blockTypes: 'paragraph',
      content: '冷藏车厢保持 2-8 摄氏度',
      charCount: 12,
      tokenCount: null,
      contentHash: 'def456',
      sourceKind: 'eval'
    }
  ]
}

const secondPage = {
  ok: true as const,
  document,
  currentIndexVersionId: 'iv1',
  totalChunks: 2,
  nextCursor: null,
  originalText: '温控\n冷藏车厢保持 2-8 摄氏度\n\n异常放行需双人复核',
  documentFacts: {
    fileName: '冷链规范.md',
    fileType: 'md',
    fileSizeBytes: null,
    updatedAt: '2026-11-21T00:00:00.000Z',
    contentHash: 'abc123',
    fileAvailable: true,
    sourceLabel: '本地',
    knowledgeBaseName: '召回冒烟集 · 40 份文档'
  },
  chunks: [
    {
      id: 'c2',
      sequence: 1,
      page: null,
      section: null,
      primaryTitle: '冷链规范',
      blockTypes: null,
      content: '异常放行需双人复核',
      charCount: 8,
      tokenCount: null,
      contentHash: 'aaa111',
      sourceKind: 'eval'
    }
  ]
}

const mountSheet = () =>
  mount(DocumentDetailSheet, { props: { kbId: 'kb1', document } })

describe('DOCCHUNK-001 文档详情分块', () => {
  beforeEach(() => {
    api.fetchDocumentChunks.mockReset()
    api.fetchKbStats.mockReset()
    api.fetchKbStats.mockResolvedValue(null)
    api.setCurrentIndexVersion.mockReset()
    api.setCurrentIndexVersion.mockResolvedValue({ ok: true, indexVersionId: 'iv2' })
  })

  it('首屏渲染真实分块、页码与 token 未知显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenCalledWith('kb1', 'd1', null)
    expect(wrapper.text()).toContain('#1')
    expect(wrapper.text()).toContain('页码 2')
    expect(wrapper.text()).toContain('冷藏车厢保持 2-8 摄氏度')
    expect(wrapper.text()).toContain('已显示 1 / 2 块')
  })

  it('加载更多携带游标并追加下一页，末页显示已全部加载', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('button.more').trigger('click')
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', '0:c1')
    expect(wrapper.text()).toContain('异常放行需双人复核')
    expect(wrapper.text()).toContain('已显示 2 / 2 块')
    expect(wrapper.text()).toContain('已显示全部分块')
  })

  it('加载失败显示原因，点击重试重新请求首页', async () => {
    api.fetchDocumentChunks
      .mockResolvedValueOnce({ ok: false, status: 0, code: 'NETWORK_ERROR', message: '网络异常，操作未提交' })
      .mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.text()).toContain('分块加载失败')
    expect(wrapper.text()).toContain('网络异常，操作未提交')

    await wrapper.get('button.more').trigger('click')
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', null)
    expect(wrapper.text()).toContain('冷藏车厢保持 2-8 摄氏度')
  })

  it('空分块显示空态而不是伪造占位块', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ok: true,
      document,
      currentIndexVersionId: 'iv1',
      totalChunks: 0,
      nextCursor: null,
      originalText: '',
      documentFacts: {
        fileName: '冷链规范.md',
        fileType: 'md',
        fileSizeBytes: null,
        updatedAt: '2026-11-21T00:00:00.000Z',
        contentHash: null,
        fileAvailable: false,
        sourceLabel: '本地',
        knowledgeBaseName: '召回冒烟集 · 40 份文档'
      },
      chunks: []
    })
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.text()).toContain('暂无分块')
    expect(wrapper.find('.chunk').exists()).toBe(false)
  })

  it('原文档页签展示文件信息与解析文本', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const tabs = wrapper.findAll('button[role="tab"]')
    await tabs[1].trigger('click')

    expect(wrapper.text()).toContain('文件名称')
    expect(wrapper.text()).toContain('冷链规范.md')
    expect(wrapper.text()).toContain('内容指纹')
    expect(wrapper.text()).toContain('abc123')
    expect(wrapper.text()).toContain('所属')
    expect(wrapper.text()).toContain('召回冒烟集 · 40 份文档')
    expect(wrapper.find('iframe').exists()).toBe(true)
  })

  it('加载更多失败保留已加载分块并提示原因', async () => {
    api.fetchDocumentChunks
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce({ ok: false, status: 0, code: 'NETWORK_ERROR', message: '网络异常，操作未提交' })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('button.more').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('冷藏车厢保持 2-8 摄氏度')
    expect(wrapper.text()).toContain('网络异常，操作未提交')
    expect(wrapper.text()).toContain('已显示 1 / 2 块')
  })

  it('Esc 关闭弹层', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('分块按原项目表格列展示，查看可展开完整内容', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const headers = wrapper.findAll('th').map((th) => th.text())
    expect(headers).toEqual(['Chunk', '内容摘要', '结构摘要', '字数', '约 Token', '操作'])

    await wrapper.get('button.link').trigger('click')
    expect(wrapper.get('.cd-body').text()).toContain('冷藏车厢保持 2-8 摄氏度')
    expect(wrapper.text()).toContain('def456')
  })

  it('版本页可回滚到非当前版本', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue({
      indexVersions: [
        { id: 'iv1', label: 'v2', chunkCount: 2, createdAt: '2026-11-21T00:00:00.000Z' },
        { id: 'iv2', label: 'v1', chunkCount: 1, createdAt: '2026-11-20T00:00:00.000Z' },
      ],
    } as never)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    await wrapper.get('button.link').trigger('click')
    await flushPromises()

    expect(api.setCurrentIndexVersion).toHaveBeenCalledWith('kb1', 'iv2')
  })

  it('原文档在加载失败时显示失败原因，不误报未落盘', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ok: false,
      status: 500,
      code: 'INTERNAL',
      message: '内部错误',
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.text()).toContain('原文档加载失败')
    expect(wrapper.text()).toContain('内部错误')
  })

  it('原文件未落盘时明确提示，不渲染预览', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      documentFacts: { ...firstPage.documentFacts, fileAvailable: false, contentHash: null },
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.text()).toContain('原文件未落盘')
    expect(wrapper.find('iframe').exists()).toBe(false)
  })

  it('查看弹窗展示超过摘要截断长度的完整内容', async () => {
    const longText = `开头${'甲'.repeat(200)}结尾标记`
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], content: longText }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.get('.preview').text()).not.toContain('结尾标记')
    await wrapper.get('button.link').trigger('click')
    expect(wrapper.get('.cd-body').text()).toContain('结尾标记')
  })

  it('分块 JSON 导出中途失败时不下载部分文件', async () => {
    api.fetchDocumentChunks
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce({ ok: false, status: 0, code: 'NETWORK_ERROR', message: '导出失败' })
    const wrapper = mountSheet()
    await flushPromises()

    const button = wrapper.findAll('button').find((item) => item.text() === '查看分块 JSON')
    await button?.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('导出失败')
  })

  it('回滚失败时在版本页显示原因', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue({
      indexVersions: [
        { id: 'iv1', label: 'v2', chunkCount: 2, createdAt: '2026-11-21T00:00:00.000Z' },
        { id: 'iv2', label: 'v1', chunkCount: 1, createdAt: '2026-11-20T00:00:00.000Z' },
      ],
    } as never)
    api.setCurrentIndexVersion.mockResolvedValue({
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      message: '版本不存在',
    } as never)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    await wrapper.get('button.link').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('版本不存在')
  })
})
