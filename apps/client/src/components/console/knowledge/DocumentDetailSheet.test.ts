// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  IndexVersionManifest,
  IndexVersionSummary,
  KnowledgeBaseStats,
  KnowledgeDocumentSummary
} from '@kore/share-type'
import DocumentDetailSheet from './DocumentDetailSheet.vue'

const api = vi.hoisted(() => ({
  fetchDocumentChunks: vi.fn(),
  // 显式声明返回联合类型，否则 vi.fn 会把 mock 结果锁成 null，逼调用方用 as never 绕类型
  fetchKbStats: vi.fn<() => Promise<KnowledgeBaseStats | null>>(async () => null),
  documentFileUrl: vi.fn((_kb: string, _doc: string, download: boolean) =>
    `/api/file?download=${download}`,
  ),
  setCurrentIndexVersion: vi.fn<
    () => Promise<{ ok: true; indexVersionId: string } | { ok: false; status: number; code: string; message: string }>
  >(async () => ({ ok: true, indexVersionId: 'iv2' })),
  buildKbIndex: vi.fn<
    (...args: unknown[]) => Promise<
      | {
          ok: true
          indexVersionId: string
          label: string
          documentCount: number
          chunkCount: number
          status: 'ready' | 'partial' | 'failed'
          failedDocuments: Array<{ id: string; name: string; reason: string; attempts: number }>
        }
      | { ok: false; status: number; code: string; message: string }
    >
  >(async () => ({
    ok: true,
    indexVersionId: 'iv2',
    label: 'v2',
    documentCount: 1,
    chunkCount: 2,
    status: 'ready',
    failedDocuments: [],
  })),
}))
const toast = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('@/api/knowledge', () => ({
  fetchDocumentChunks: api.fetchDocumentChunks,
  fetchKbStats: api.fetchKbStats,
  documentFileUrl: api.documentFileUrl,
  setCurrentIndexVersion: api.setCurrentIndexVersion,
  buildKbIndex: api.buildKbIndex,
}))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: toast.push }) }))

const document: KnowledgeDocumentSummary = {
  id: 'd1',
  knowledgeBaseId: 'kb1',
  name: '冷链规范.md',
  ext: 'md',
  status: 'indexed',
  chunkCount: 2,
  charCount: 1400,
  sourceKind: 'text',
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

/**
 * 完整 KB 统计 fixture：接口契约变化时这里会直接类型报错，避免用 as never 静默漂移。
 */
const kbStats = (indexVersions: (IndexVersionSummary & { manifest: IndexVersionManifest | null })[]): KnowledgeBaseStats => ({
  kbId: 'kb1',
  documentCount: 1,
  chunkCount: 2,
  indexVersionCount: indexVersions.length,
  documents: { indexed: 1, processing: 0, failed: 0, deleted: 0 },
  indexVersions,
  averageChunks: 2,
  readyPercent: 100,
  chunkSize: null,
  currentIndexVersionId: indexVersions.at(-1)?.id ?? null,
})

const version = (
  id: string,
  label: string,
  chunkCount: number,
  createdAt: string,
  manifest: IndexVersionManifest | null = null,
): IndexVersionSummary & { manifest: IndexVersionManifest | null } => ({
  id,
  label,
  createdAt,
  documentCount: 1,
  chunkCount,
  status: chunkCount > 0 ? 'ready' : 'dirty',
  manifest,
})

/**
 * 说明：本文件里凡是 readFileSync + 正则匹配 .vue 源码的用例，都是「源码守卫」而不是渲染断言。
 * happy-dom 不计算 scoped CSS，量不到真实布局，只能靠源码把关键值钉住。
 * 它们能防「值被改回去」，防不住「选择器写错导致规则不生效」；真正验证行为的是 mount 后的结构/文案断言。
 */
describe('DOCCHUNK-001 文档详情分块', () => {
  beforeEach(() => {
    api.fetchDocumentChunks.mockReset()
    api.fetchKbStats.mockReset()
    api.fetchKbStats.mockResolvedValue(null)
    api.setCurrentIndexVersion.mockReset()
    api.setCurrentIndexVersion.mockResolvedValue({ ok: true, indexVersionId: 'iv2' })
    api.buildKbIndex.mockReset()
    toast.push.mockReset()
    api.buildKbIndex.mockResolvedValue({
      ok: true,
      indexVersionId: 'iv2',
      label: 'v2',
      documentCount: 1,
      chunkCount: 2,
      status: 'ready',
      failedDocuments: [],
    })
  })

  it('首屏渲染真实分块、页码与 token 未知显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenCalledWith('kb1', 'd1', null)
    expect(wrapper.text()).toContain('#1')
    expect(wrapper.text()).toContain('p.2')
    expect(wrapper.text()).toContain('冷藏车厢保持 2-8 摄氏度')
    expect(wrapper.text()).toContain('已显示 1 / 2 块')
  })

  it('加载更多携带游标并追加下一页，末页显示已全部加载', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('button.chunk-more').trigger('click')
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
    expect(wrapper.text()).toContain('来源')
    expect(wrapper.text()).toContain('所属')
    expect(wrapper.text()).toContain('召回冒烟集 · 40 份文档')
    expect(wrapper.find('iframe').exists()).toBe(true)
  })

  it('文件大小按 KB 展示，无字节来源显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      documentFacts: { ...firstPage.documentFacts, fileSizeBytes: 245235 },
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.get('.facts').text()).toContain('239.5 KB')

    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      documentFacts: { ...firstPage.documentFacts, fileSizeBytes: null },
    })
    const empty = mountSheet()
    await flushPromises()
    await empty.findAll('button[role="tab"]')[1].trigger('click')
    expect(empty.get('.facts').text()).toContain('文件大小—')
  })

  it('加载更多失败保留已加载分块并提示原因', async () => {
    api.fetchDocumentChunks
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce({ ok: false, status: 0, code: 'NETWORK_ERROR', message: '网络异常，操作未提交' })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('button.chunk-more').trigger('click')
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

  it('分块卡片可点击查看，弹窗展示完整字段', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.findAll('.chunk')).toHaveLength(1)
    await wrapper.get('.chunk').trigger('click')
    expect(wrapper.get('.cd-raw').text()).toContain('冷藏车厢保持 2-8 摄氏度')
    expect(wrapper.text()).toContain('def456')
  })

  it('版本页可回滚到非当前版本', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    await wrapper.get('button.rollback').trigger('click')
    await flushPromises()

    expect(api.setCurrentIndexVersion).toHaveBeenCalledWith('kb1', 'iv2')
  })

  it('新建版本按 v{n+1} 调构建接口，成功后回读版本与分块', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 2, '2026-11-21T00:00:00.000Z')]),
    )
    const wrapper = mountSheet()
    await flushPromises()
    await wrapper.findAll('button[role="tab"]')[2].trigger('click')

    const create = wrapper.findAll('button').find((item) => item.text().trim() === '新建版本')
    if (create === undefined) throw new Error('未找到新建版本按钮')
    await create.trigger('click')
    await flushPromises()

    expect(api.buildKbIndex).toHaveBeenCalledWith('kb1', { label: 'v2' })
    expect(api.fetchDocumentChunks).toHaveBeenCalledTimes(2)
  })

  it('新建版本成功后版本列表立即出现新版本，不需要重新打开文档', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats
      .mockResolvedValueOnce(kbStats([version('iv1', 'v1', 2, '2026-11-21T00:00:00.000Z')]))
      .mockResolvedValue(
        kbStats([
          version('iv1', 'v1', 2, '2026-11-21T00:00:00.000Z'),
          version('iv2', 'v2', 2, '2026-11-22T00:00:00.000Z'),
        ]),
      )
    api.buildKbIndex.mockResolvedValue({
      ok: true,
      indexVersionId: 'iv2',
      label: 'v2',
      documentCount: 1,
      chunkCount: 2,
      status: 'ready',
      failedDocuments: [],
    })
    const wrapper = mountSheet()
    await flushPromises()
    await wrapper.findAll('button[role="tab"]')[2].trigger('click')

    const create = wrapper.findAll('button').find((item) => item.text().trim() === '新建版本')
    if (create === undefined) throw new Error('未找到新建版本按钮')
    await create.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('v2')
    expect(wrapper.emitted('versionsChanged')).toHaveLength(1)
  })

  it('点击新建版本立即给出开始提示与重建中状态，不再静默等待', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 2, '2026-11-21T00:00:00.000Z')]),
    )
    let release: (value: unknown) => void = () => {}
    api.buildKbIndex.mockImplementation(
      () => new Promise((done) => {
        release = done as (value: unknown) => void
      }),
    )
    const wrapper = mountSheet()
    await flushPromises()
    await wrapper.findAll('button[role="tab"]')[2].trigger('click')

    const create = wrapper.findAll('button').find((item) => item.text().trim() === '新建版本')
    if (create === undefined) throw new Error('未找到新建版本按钮')
    await create.trigger('click')
    await flushPromises()

    expect(toast.push).toHaveBeenCalledWith(expect.stringContaining('开始新建 v2'))
    expect(wrapper.text()).toContain('正在重建分块')

    release({
      ok: true,
      indexVersionId: 'iv2',
      label: 'v2',
      documentCount: 1,
      chunkCount: 2,
      status: 'ready',
      failedDocuments: [],
    })
    await flushPromises()

    expect(toast.push).toHaveBeenCalledWith(expect.stringContaining('已建立'))
  })

  it('新建版本 partial 时列出失败文档，不假装全部成功', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 2, '2026-11-21T00:00:00.000Z')]),
    )
    api.buildKbIndex.mockResolvedValue({
      ok: true,
      indexVersionId: 'iv2',
      label: 'v2',
      documentCount: 1,
      chunkCount: 2,
      status: 'partial',
      failedDocuments: [{ id: 'd1', name: '冷链规范.md', reason: '解析失败', attempts: 3 }],
    })
    const wrapper = mountSheet()
    await flushPromises()
    await wrapper.findAll('button[role="tab"]')[2].trigger('click')

    const create = wrapper.findAll('button').find((item) => item.text().trim() === '新建版本')
    if (create === undefined) throw new Error('未找到新建版本按钮')
    await create.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('部分文档解析失败')
    expect(wrapper.text()).toContain('冷链规范.md')
  })

  it('新建版本 failed 时报告构建未完成，不当作成功', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 2, '2026-11-21T00:00:00.000Z')]),
    )
    api.buildKbIndex.mockResolvedValue({
      ok: true,
      indexVersionId: 'iv2',
      label: 'v2',
      documentCount: 1,
      chunkCount: 0,
      status: 'failed',
      failedDocuments: [{ id: 'd1', name: '冷链规范.md', reason: '解析失败', attempts: 3 }],
    })
    const wrapper = mountSheet()
    await flushPromises()
    await wrapper.findAll('button[role="tab"]')[2].trigger('click')

    const create = wrapper.findAll('button').find((item) => item.text().trim() === '新建版本')
    if (create === undefined) throw new Error('未找到新建版本按钮')
    await create.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('构建未完成')
    expect(wrapper.text()).toContain('冷链规范.md')
  })

  it('底部删除按钮把文档抛给父层，不在弹层里直接删', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const remove = wrapper.findAll('button').find((item) => item.text().trim() === '删除')
    if (remove === undefined) throw new Error('未找到删除按钮')
    await remove.trigger('click')

    expect(wrapper.emitted('delete')?.[0]?.[0]).toMatchObject({ id: 'd1' })
  })

  it('查看分块 JSON 会翻完游标并触发下载', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:chunks')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const wrapper = mountSheet()
    await flushPromises()

    const exportButton = wrapper.findAll('button').find((item) => item.text().trim() === '查看分块 JSON')
    if (exportButton === undefined) throw new Error('未找到导出按钮')
    await exportButton.trigger('click')
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenCalledTimes(2)
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:chunks')
    createObjectURL.mockRestore()
    revokeObjectURL.mockRestore()
    click.mockRestore()
  })

  it('0 块文档导出时给出可见提示，而不是静默无反应', async () => {
    const emptyPage = {
      ...firstPage,
      document: { ...document, chunkCount: 0 },
      totalChunks: 0,
      nextCursor: null,
      chunks: [],
    }
    api.fetchDocumentChunks.mockResolvedValue(emptyPage)
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:none')
    const wrapper = mountSheet()
    await flushPromises()

    const exportButton = wrapper.findAll('button').find((item) => item.text().trim() === '查看分块 JSON')
    if (exportButton === undefined) throw new Error('未找到导出按钮')
    await exportButton.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('当前索引版本下没有可导出的分块')
    expect(createObjectURL).not.toHaveBeenCalled()
    createObjectURL.mockRestore()
  })

  it('游标不前进时中止导出，不下载重复分块也不死循环', async () => {
    api.fetchDocumentChunks.mockResolvedValue({ ...firstPage, nextCursor: 'stuck' })
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:stuck')
    const wrapper = mountSheet()
    await flushPromises()

    const exportButton = wrapper.findAll('button').find((item) => item.text().trim() === '查看分块 JSON')
    if (exportButton === undefined) throw new Error('未找到导出按钮')
    await exportButton.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('分块游标未前进')
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(exportButton.attributes('disabled')).toBeUndefined()
    createObjectURL.mockRestore()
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

  it('原文件未落盘时用解析文本兜底预览，并明确标注不是原文件', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      documentFacts: { ...firstPage.documentFacts, fileAvailable: false, contentHash: null },
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.text()).toContain('原文件未落盘')
    expect(wrapper.text()).toContain('冷藏车厢保持 2-8 摄氏度')
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(wrapper.find('.dl').exists()).toBe(false)
  })

  it('查看弹窗展示超过摘要截断长度的完整内容', async () => {
    const longText = `开头${'甲'.repeat(200)}结尾标记`
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], content: longText }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.get('.preview').text()).toContain('结尾标记')
    await wrapper.get('.chunk').trigger('click')
    expect(wrapper.get('.cd-raw').text()).toContain('结尾标记')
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
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    api.setCurrentIndexVersion.mockResolvedValue({
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      message: '版本不存在',
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    await wrapper.get('button.rollback').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('版本不存在')
  })

  it('docx 原文档按文件类型走 docx 渲染器，不落到 iframe', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      document: { ...document, name: '联调大纲.docx', ext: 'docx' },
      documentFacts: { ...firstPage.documentFacts, fileName: '联调大纲.docx', fileType: 'docx' },
    })
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document: { ...document, name: '联调大纲.docx', ext: 'docx' } },
    })
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.find('.docx-shell').exists()).toBe(true)
    expect(wrapper.find('iframe').exists()).toBe(false)
  })

  it('分块与版本共用同一滚动主区，切换页签不换容器', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(kbStats([]))
    const wrapper = mountSheet()
    await flushPromises()

    const sheet = wrapper.get('.sheet').element
    const main = wrapper.get('.doc-bd').element

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.get('.doc-bd').element).toBe(main)
    expect(wrapper.get('.sheet').element).toBe(sheet)
  })

  it('分块按原项目表格展示六列，行内点击可打开详情', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const headers = wrapper.findAll('table.ctable thead th').map((th) => th.text())
    expect(headers).toEqual(['Chunk', '内容摘要', '结构摘要', '字数', '约 Token', '操作'])

    await wrapper.get('tbody tr.chunk').trigger('click')
    expect(wrapper.get('.cd-raw').text()).toContain('冷藏车厢保持 2-8 摄氏度')
  })

  it('结构摘要展示章节路径与块类型，缺失字段显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const cells = wrapper.findAll('tbody tr.chunk td')
    expect(cells[2].text()).toContain('1 种结构类型')
    expect(cells[2].text()).toContain('父字段')
    expect(cells[2].text()).toContain('冷链规范')
    expect(cells[2].text()).toContain('主要路径')
    expect(cells[2].text()).toContain('温控')
    expect(cells[2].text()).toContain('页码 2')
    expect(cells[2].text()).toContain('paragraph')
    expect(cells[4].text()).toBe('—')
  })

  it('结构摘要同时给出父字段、偏移与页码，偏移无来源显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const structure = wrapper.findAll('tbody tr.chunk td')[2].text()
    expect(structure).toContain('父字段')
    expect(structure).toContain('冷链规范')
    expect(structure).toContain('偏移 —')
    expect(structure).toContain('页码 2')
    expect(structure).toContain('paragraph')
  })

  it('重复结构类型去重后只展示一枚标签', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], blockTypes: 'heading heading paragraph' }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    const tags = wrapper.findAll('tbody tr.chunk .tag').map((item) => item.text())
    expect(tags).toEqual(['heading', 'paragraph'])
    expect(wrapper.findAll('tbody tr.chunk td')[2].text()).toContain('2 种结构类型')
  })

  it('结构类型超过四种时不截断：计数与标签数必须一致', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], blockTypes: 'heading paragraph list table code' }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    const tags = wrapper.findAll('tbody tr.chunk .tag').map((item) => item.text())
    expect(tags).toEqual(['heading', 'paragraph', 'list', 'table', 'code'])
    expect(wrapper.findAll('tbody tr.chunk td')[2].text()).toContain('5 种结构类型')
  })

  it('分块详情弹窗按原项目结构展示 Review 重点、四项事实、结构状态与原文', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('tbody tr.chunk').trigger('click')
    expect(wrapper.get('.cd-head').text()).toContain('Chunk #1')
    const meta = wrapper.get('.cd-meta').text()
    expect(meta).toContain('字数 12')
    expect(meta).toContain('约 Token —')
    expect(meta).toContain('偏移 —')
    expect(meta).toContain('路径 冷链规范 / 温控')
    expect(meta).toContain('类型 paragraph')

    expect(wrapper.text()).toContain('Review 重点')
    const dt = wrapper.findAll('.cd-facts-grid dt').map((item) => item.text())
    expect(dt.slice(0, 4)).toEqual(['章节路径', '结构类型', '页码范围', '偏移范围'])
    const dd = wrapper.findAll('.cd-facts-grid dd').map((item) => item.text())
    expect(dd.slice(0, 4)).toEqual(['冷链规范 / 温控', 'paragraph', '2', '—'])
    // 真实库无 block 元数据，父字段/来源/指纹/字数单独成卡，避免丢原项目字段
    expect(dt.slice(4)).toEqual(['父字段', '来源类型', '内容指纹', '字数'])
    expect(dd.slice(4)).toEqual(['冷链规范', 'eval', 'def456', '12'])

    expect(wrapper.text()).toContain('结构状态')
    expect(wrapper.text()).toContain('Chunk 原文')
    expect(wrapper.get('.cd-raw').text()).toContain('冷藏车厢保持 2-8 摄氏度')
  })

  it('章节与块类型缺失时显示「—」与无结构块元数据，token 无来源显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(secondPage)
    const wrapper = mountSheet()
    await flushPromises()

    const cells = wrapper.findAll('tbody tr.chunk td')
    expect(cells[2].text()).toContain('无结构块元数据')
    expect(cells[2].findAll('.tag')).toHaveLength(0)
    expect(cells[4].text()).toBe('—')
  })

  it('标题与章节都缺失时字段显示「—」，不编造占位', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], primaryTitle: null, section: null, blockTypes: null }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    const cells = wrapper.findAll('tbody tr.chunk td')
    expect(cells[2].text()).toContain('父字段—')
    expect(cells[2].text()).toContain('主要路径—')
    expect(cells[2].findAll('.tag')).toHaveLength(0)
  })

  it('详情弹窗展示真实分块字段，不只展示正文', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('tbody tr.chunk').trigger('click')
    const dialog = wrapper.get('.cdialog').text()
    expect(dialog).toContain('Chunk #1')
    expect(dialog).toContain('冷链规范')
    expect(dialog).toContain('章节路径')
    expect(dialog).toContain('温控')
    expect(dialog).toContain('paragraph')
    expect(dialog).toContain('12')
    expect(dialog).toContain('偏移范围')
  })

  it('版本页非当前版本提供回滚按钮，索引配置成对展示六项', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.findAll('.rev')).toHaveLength(2)
    expect(wrapper.findAll('.rev .rollback')).toHaveLength(1)
    const configKeys = wrapper.findAll('.pcfg .k').map((item) => item.text())
    expect(configKeys).toEqual(['解析器', '分块策略', 'chunk_size', 'overlap', '向量模型', '距离度量'])
  })

  it('分块视图右侧栏包含文档、引用与命中、索引版本三组', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const labels = wrapper.findAll('.doc-side .st').map((item) => item.text())
    expect(labels).toEqual(['文档', '引用与命中', '索引版本'])
    expect(wrapper.get('.doc-side').text()).toContain('所属')
    expect(wrapper.get('.doc-side').text()).toContain('召回冒烟集 · 40 份文档')
  })

  it('侧栏状态使用 v4 徽标，索引版本列表标注当前版本', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 442, '2026-11-21T00:00:00.000Z')]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    const badge = wrapper.get('.doc-side .badge')
    expect(badge.classes()).toContain('ok')
    expect(badge.text()).toBe('就绪')
    expect(wrapper.get('.doc-side .vmini').text()).toContain('当前')
  })

  it('底部操作在三个页签都可用，分块计数只在分块页显示', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.text()).toContain('已显示 1 / 2 块')

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.text()).toContain('删除')
    expect(wrapper.text()).toContain('查看分块 JSON')
    // 原文档与分块都常驻挂载，只切显隐；exists 对 v-show 隐藏节点恒为真，因此断言 v-show 写入的 display
    expect((wrapper.find('.orig').element as HTMLElement).style.display).toBe('')
    expect((wrapper.find('.doc-main').element as HTMLElement).style.display).toBe('none')

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.text()).toContain('下载原文')
    expect(wrapper.text()).toContain('删除')
    expect(wrapper.text()).toContain('查看分块 JSON')
    expect((wrapper.find('.orig').element as HTMLElement).style.display).toBe('none')
    expect((wrapper.find('.doc-main').element as HTMLElement).style.display).toBe('')
    expect(wrapper.text()).toContain('索引配置')
    // 该 fixture 的版本没有 manifest 快照：六项必须如实留空，不能拿运行配置补
    expect(wrapper.findAll('.pcfg > div').map((item) => item.text())).toEqual([
      '解析器—',
      '分块策略—',
      'chunk_size—',
      'overlap—',
      '向量模型—',
      '距离度量—',
    ])
  })

  it('索引配置读当前版本的 manifest 快照，六项逐字段渲染', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v1', 442, '2026-11-21T00:00:00.000Z', {
          parser: '按扩展名匹配',
          chunkStrategy: 'heading_recursive',
          chunkSize: 1400,
          chunkOverlap: 0,
          embeddingModel: 'Qwen/Qwen3-Embedding-0.6B',
          embeddingDimensions: 1024,
          distanceMetric: 'cosine',
        }),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.findAll('.pcfg > div').map((item) => item.text())).toEqual([
      '解析器按扩展名匹配',
      '分块策略heading_recursive',
      'chunk_size1400',
      'overlap0',
      '向量模型Qwen/Qwen3-Embedding-0.6B · 1024',
      '距离度量cosine',
    ])
  })

  it('manifest 缺向量字段时只有那一项留空，其余照常显示', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v1', 442, '2026-11-21T00:00:00.000Z', {
          parser: '按扩展名匹配',
          chunkStrategy: 'heading_recursive',
          chunkSize: 1400,
          chunkOverlap: 0,
          embeddingModel: null,
          embeddingDimensions: null,
          distanceMetric: 'cosine',
        }),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const rows = wrapper.findAll('.pcfg > div').map((item) => item.text())
    expect(rows[2]).toBe('chunk_size1400')
    expect(rows[4]).toBe('向量模型—')
    expect(rows[5]).toBe('距离度量cosine')
  })

  it('分块表头不吸顶：滚动时表头随内容滚走，避免与行错位', () => {
    const source = readFileSync(join(__dirname, 'DocumentDetailSheet.vue'), 'utf8')
    const headRule = source.match(/\.ctable thead th \{[\s\S]*?\}/)?.[0] ?? ''
    expect(headRule).not.toBe('')
    expect(headRule).not.toContain('sticky')
  })

  it('页签只占主列、侧栏跨页签行：右侧栏顶部与页签齐平，不被整行页签压到下面', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    // 页签必须与右侧栏同属一个网格容器，才能被 CSS 放进第 1 列第 1 行
    expect(wrapper.find('.sheet-b > .dtabs').exists()).toBe(true)
    // 主列与侧栏是 sheet-b 的直接网格项；中间不能再套一层容器，否则侧栏无法跨行
    expect(wrapper.find('.sheet-b > .doc-main').exists()).toBe(true)
    expect(wrapper.find('.sheet-b > .doc-side').exists()).toBe(true)

    const source = readFileSync(join(__dirname, 'DocumentDetailSheet.vue'), 'utf8')
    const bodyRule = source.match(/\.sheet-b \{[\s\S]*?\}/)?.[0] ?? ''
    expect(bodyRule).toContain('grid-template-columns')
    const sideRule = source.match(/\.doc-side \{[\s\S]*?\}/)?.[0] ?? ''
    expect(sideRule).toContain('grid-row: 1 / span 2')
    // v4 的原文档页同样保留右侧栏：与分块/版本同占第 1 列第 2 行，切页签版心不跳
    const origRule = source.match(/\.orig \{[\s\S]*?\}/)?.[0] ?? ''
    expect(origRule).toContain('grid-column: 1;')
    expect(origRule).not.toContain('1 / -1')
  })

  it('切到原文档时右侧栏保留、主列收起：三个页签共用同一版心', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    // 原文档打开时只收起主列；右侧栏与页签都留在原位，版心宽度不变
    expect((wrapper.find('.doc-main').element as HTMLElement).style.display).toBe('none')
    expect(wrapper.find('.doc-side').exists()).toBe(true)
    expect(wrapper.find('.orig').exists()).toBe(true)
  })

  it('分块弹窗高度按视口收口、原文区不再被 300px 硬上限截断', () => {
    const source = readFileSync(join(__dirname, 'DocumentDetailSheet.vue'), 'utf8')
    const dialogRule = source.match(/\.cdialog \{[\s\S]*?\}/)?.[0] ?? ''
    expect(dialogRule).toContain('calc(100vh - 48px)')
    // 锁住「移除硬上限」这个意图：max-height 必须按视口算，不能退回写死的 760px
    const maxHeight = dialogRule.match(/max-height:[^;]+;/)?.[0] ?? ''
    expect(maxHeight).toContain('calc(100vh - 48px)')
    expect(maxHeight).not.toContain('760px')
    const rawRule = source.match(/\.cd-raw \{[\s\S]*?\}/)?.[0] ?? ''
    expect(rawRule).not.toContain('max-height: 300px')
  })

  it('分块弹窗字段值不截断：长指纹与长章节路径换行完整显示', () => {
    const source = readFileSync(join(__dirname, 'DocumentDetailSheet.vue'), 'utf8')
    const ddRule = source.match(/\.cd-facts-grid dd \{[\s\S]*?\}/)?.[0] ?? ''
    expect(ddRule).not.toBe('')
    expect(ddRule).not.toContain('text-overflow: ellipsis')
    expect(ddRule).not.toContain('white-space: nowrap')
  })

  it('docx 页面按容器宽度重排：不横向溢出，A4 页左右都不被裁', () => {
    const source = readFileSync(join(__dirname, 'DocumentDetailSheet.vue'), 'utf8')
    const shellRule = source.match(/\.docx-shell \{[\s\S]*?\}/)?.[0] ?? ''
    // 真正决定「不被裁」的是页宽规则：让页面按容器宽度重排，而不是溢出后靠滚动补救
    expect(shellRule).not.toContain('overflow-x: auto')
    expect(shellRule).toContain('overflow: auto')
    // 库把页宽写成内联 595.3pt；没有 !important 时容器窄于 A4 就会被居中裁掉两侧
    const pageRule = source.match(/\.docx-shell :deep\(\.docx-wrapper > section\.docx\) \{[\s\S]*?\}/)?.[0] ?? ''
    expect(pageRule).toContain('width: 100% !important')
  })

  it('docx 解析失败时给出可读提示，而不是留一块白板', async () => {
    const docxDocument = { ...document, name: '联调大纲.docx', ext: 'docx' }
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      document: docxDocument,
      documentFacts: { ...firstPage.documentFacts, fileName: '联调大纲.docx', fileType: 'docx' },
    })
    const wrapper = mount(DocumentDetailSheet, { props: { kbId: 'kb1', document: docxDocument } })
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    // 库只 emit error 不抛异常；不接就是静默白块，用户会以为「不支持 docx」
    wrapper.getComponent({ name: 'VueOfficeDocx' }).vm.$emit('error', new Error('bad zip'))
    await flushPromises()
    expect(wrapper.text()).toContain('DOCX 解析失败')
  })

  it('版本页回滚按钮与 v4 同款：复用 .btn.sm，不另造一套按钮样式', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const rollback = wrapper.get('.rev .rollback')
    expect(rollback.classes()).toEqual(expect.arrayContaining(['btn', 'sm']))

    // 回滚按钮不能有第二套度量：v4 的 .btn.sm 是 26px 高、12px 字号
    const source = readFileSync(join(__dirname, 'DocumentDetailSheet.vue'), 'utf8')
    expect(source).not.toMatch(/\.rollback \{/)
  })

  it('chunk 弹窗「块数」只在有逐 block 明细时才计数，本库只有类型标签时如实显示 —', async () => {
    // 真实库只存 block_types 标签串（如 "paragraph table"），没有逐 block 明细；
    // 块数 = blocks.length，不能用类型数冒充，否则 3 个 heading+paragraph 块会显示成 2。
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], blockTypes: 'paragraph,table' }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('tbody tr.chunk').trigger('click')
    const meta = wrapper.get('.cd-meta').text()
    expect(meta).toContain('块数 —')
    expect(meta).not.toContain('块数 2')
    // 类型仍按去重后的标签展示，两个概念不混用
    expect(meta).toContain('类型 paragraph / table')
  })

  it('blockTypes 同时兼容逗号与空白分隔，不把 "a,b" 当成一种类型', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], blockTypes: 'paragraph, table  heading' }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    const tags = wrapper.findAll('tbody tr.chunk .tag').map((item) => item.text())
    expect(tags).toEqual(['paragraph', 'table', 'heading'])
    expect(wrapper.get('tbody tr.chunk .sstatus').text()).toContain('3 种结构类型')
  })

  it('底部按 v4 布局右对齐：查看分块 JSON 与重建索引在右，下载/删除在左', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const footer = wrapper.get('.sheet-f')
    expect(footer.findAll('.left .btn').map((item) => item.text())).toEqual(['下载原文', '删除'])
    expect(footer.findAll(':scope > .btn').map((item) => item.text())).toEqual([
      '查看分块 JSON',
      '重建索引',
    ])
    expect(footer.get('.btn.primary').text()).toBe('重建索引')
  })

  it('点击重建索引把文档抛给父层，不在详情内自行构建', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('.sheet-f .btn.primary').trigger('click')
    expect(wrapper.emitted('rebuild')).toEqual([[document]])
    // v4 行为：点击重建先收起详情，由父层统一提示构建结果
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('版本页与分块页共用同一右侧栏', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    const labelsBefore = wrapper.findAll('.doc-side .st').map((item) => item.text())
    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const labelsAfter = wrapper.findAll('.doc-side .st').map((item) => item.text())

    expect(labelsBefore).toEqual(['文档', '引用与命中', '索引版本'])
    expect(labelsAfter).toEqual(labelsBefore)
  })

  it('版本按创建时间倒序展示，最新在前', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv0', 'v1', 1, '2026-11-19T00:00:00.000Z'),
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const labels = wrapper.findAll('.rev .ri b').map((item) => item.text())
    expect(labels[0]).toContain('v2')
    expect(labels[1]).toContain('v1')
  })

  it('超过五个版本时只渲染最近五个，与「保留最近 5 个」的承诺一致', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    // 接口若返回 7 条（例如服务端裁剪失效），前端仍须只渲染最近 5 个，
    // 否则「保留最近 5 个」的标签就成了谎话。
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v1', 1, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v2', 2, '2026-11-22T00:00:00.000Z'),
        version('iv3', 'v3', 3, '2026-11-23T00:00:00.000Z'),
        version('iv4', 'v4', 4, '2026-11-24T00:00:00.000Z'),
        version('iv5', 'v5', 5, '2026-11-25T00:00:00.000Z'),
        version('iv6', 'v6', 6, '2026-11-26T00:00:00.000Z'),
        version('iv7', 'v7', 7, '2026-11-27T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const rows = wrapper.findAll('.rev .ri b').map((item) => item.text())
    expect(rows).toHaveLength(5)
    expect(rows[0]).toContain('v7')
    expect(rows[4]).toContain('v3')
  })

  it('索引版本读取失败显示失败态而不是空态', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    api.fetchKbStats.mockResolvedValue(null)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.text()).toContain('索引版本加载失败')
    expect(wrapper.text()).not.toContain('暂无索引版本')
  })

  it('版本页按 v4 口径展示版本号/块数/当前徽标与索引配置', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 442, '2026-11-21T00:00:00.000Z')]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.get('.doc-side').text()).toContain('2 块')
    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.text()).toContain('索引版本 · 保留最近 5 个')
    expect(wrapper.text()).toContain('v1 · 2 个分块')
    expect(wrapper.text()).toContain('当前')
    expect(wrapper.text()).toContain('当前版本')
  })

  it('索引配置六项均无真实来源时全部显示「—」，不写死 cosine', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(kbStats([]))
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const values = wrapper.findAll('.pcfg .v').map((item) => item.text())
    expect(values).toEqual(['—', '—', '—', '—', '—', '—'])
  })

  it('当前版本存在但 manifest 为 null（建于加列之前）时六项仍为「—」', async () => {
    // 这条锁的是「有版本 ≠ 有快照」：只看有没有版本会误判，必须落到 manifest 本身。
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 442, '2026-11-21T00:00:00.000Z', null)]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    // 版本行照常渲染，说明「版本存在」这个前提成立
    expect(wrapper.text()).toContain('v1 · 2 个分块')
    expect(wrapper.findAll('.pcfg .v').map((item) => item.text())).toEqual([
      '—',
      '—',
      '—',
      '—',
      '—',
      '—',
    ])
  })

  it('索引版本为空数组时显示暂无索引版本', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(kbStats([]))
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.text()).toContain('暂无索引版本')
    expect(wrapper.find('button.rollback').exists()).toBe(false)
  })

  it('分块加载失败时用统计里的当前版本兜底，版本页仍可回滚', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ok: false,
      status: 500,
      code: 'INTERNAL',
      message: '内部错误',
    })
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.text()).not.toContain('当前索引版本未知')
    expect(wrapper.findAll('button.rollback')).toHaveLength(1)
  })

  it('分块与统计都拿不到当前版本时不显示回滚按钮，并提示当前版本未知', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ok: false,
      status: 500,
      code: 'INTERNAL',
      message: '内部错误',
    })
    api.fetchKbStats.mockResolvedValue({
      ...kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
      currentIndexVersionId: null,
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.findAll('button.rollback')).toHaveLength(0)
    expect(wrapper.text()).toContain('当前索引版本未知')
  })

  it('历史版本无文档级块数来源时显示「—」，不拿全库数冒充', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 442, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 300, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const rows = wrapper.findAll('.rev .ri b').map((item) => item.text())
    // firstPage.currentIndexVersionId = iv1，文档自身 2 块
    expect(rows[0]).toContain('2 个分块')
    expect(rows[1]).toContain('— 个分块')
  })

  it('回滚成功后当前徽标与回滚按钮随之移动', async () => {
    // 回滚后服务端 current pointer 变化，重新拉分块返回新指针。
    api.fetchDocumentChunks
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValue({ ...firstPage, currentIndexVersionId: 'iv2' })
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.findAll('.rev .cnt')).toHaveLength(1)
    await wrapper.get('button.rollback').trigger('click')
    await flushPromises()

    expect(api.setCurrentIndexVersion).toHaveBeenCalledWith('kb1', 'iv2')
    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', null)
    const rows = wrapper.findAll('.rev')
    expect(rows[0].find('.cnt').exists()).toBe(false)
    expect(rows[1].find('.cnt').exists()).toBe(true)
    expect(rows[0].find('button.rollback').exists()).toBe(true)
    expect(rows[1].find('button.rollback').exists()).toBe(false)
  })

  it('回滚到块数不同的版本后，当前行显示新块数而不是旧快照', async () => {
    api.fetchDocumentChunks
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValue({ ...firstPage, totalChunks: 1, currentIndexVersionId: 'iv2' })
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    await wrapper.get('button.rollback').trigger('click')
    await flushPromises()

    const rows = wrapper.findAll('.rev .ri b').map((item) => item.text())
    expect(rows[1]).toContain('1 个分块')
    expect(wrapper.get('.doc-side').text()).toContain('1 块')
  })

  it('docx 切走再切回原文档时常驻挂载，不重建实例', async () => {
    api.fetchDocumentChunks.mockResolvedValue({
      ...firstPage,
      document: { ...document, name: '联调大纲.docx', ext: 'docx' },
      documentFacts: { ...firstPage.documentFacts, fileName: '联调大纲.docx', fileType: 'docx' },
    })
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document: { ...document, name: '联调大纲.docx', ext: 'docx' } },
    })
    await flushPromises()

    const tabs = wrapper.findAll('button[role="tab"]')
    await tabs[1].trigger('click')
    await flushPromises()
    expect(wrapper.find('.docx-shell').exists()).toBe(true)

    await tabs[0].trigger('click')
    await tabs[1].trigger('click')
    // 原文档常驻挂载：切走再切回仍是同一个节点，不重建、不重新请求
    expect(wrapper.find('.docx-shell').exists()).toBe(true)
    expect(wrapper.findAllComponents({ name: 'VueOfficeDocx' })).toHaveLength(1)
  })

  it('docx 直接按真实版面渲染，不叠加「正在排版」遮罩造成切换闪动', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      document: { ...document, name: '联调大纲.docx', ext: 'docx' },
      documentFacts: { ...firstPage.documentFacts, fileName: '联调大纲.docx', fileType: 'docx' },
    })
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document: { ...document, name: '联调大纲.docx', ext: 'docx' } },
    })
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.find('.docx-shell').exists()).toBe(true)
    expect(wrapper.find('.docx-pending').exists()).toBe(false)
    const source = readFileSync(join(__dirname, 'DocumentDetailSheet.vue'), 'utf8')
    expect(source).not.toContain('docx-pending')
    expect(source).not.toContain("'is-ready'")
  })

  it('按 chunkId 定位命中分块，不提示旧版本', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document, focus: { chunkId: 'c1', page: 2, section: '温控' } },
    })
    await flushPromises()

    expect(wrapper.find('#chunk-c1').exists()).toBe(true)
    expect(wrapper.find('.cdialog').exists()).toBe(true)
    expect(wrapper.get('.cdialog').text()).toContain('#1')
    expect(wrapper.text()).not.toContain('旧版本')
  })

  it('命中分块不在当前 manifest 时提示来自旧版本', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document, focus: { chunkId: 'old', page: null, section: null } },
    })
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', '0:c1')
    expect(wrapper.text()).toContain('旧版本')
  })

  it('命中分块在后续页时自动翻页定位，不误报旧版本', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document, focus: { chunkId: 'c2', page: null, section: null } },
    })
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', '0:c1')
    expect(wrapper.find('#chunk-c2').exists()).toBe(true)
    expect(wrapper.get('.cdialog').text()).toContain('#2')
    expect(wrapper.text()).not.toContain('旧版本')
  })

  it('首页存在同页同章节的块时，仍以 chunkId 为准翻到真实命中', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document, focus: { chunkId: 'c2', page: 2, section: '温控' } },
    })
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', '0:c1')
    expect(wrapper.get('.cdialog').text()).toContain('#2')
  })

  it('同一份文档换了命中分块时重新定位，不停留在上一个分块', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document, focus: { chunkId: 'c1', page: 2, section: '温控' } },
    })
    await flushPromises()
    expect(wrapper.get('.cdialog').text()).toContain('#1')

    await wrapper.setProps({ focus: { chunkId: 'c2', page: null, section: null } })
    await flushPromises()

    expect(wrapper.get('.cdialog').text()).toContain('#2')
  })
})
