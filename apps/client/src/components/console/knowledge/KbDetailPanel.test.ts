// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { computed } from 'vue'
import KbDetailPanel from './KbDetailPanel.vue'
import { clearKnowledgeSnapshots } from '@/api/knowledge-cache'

const api = vi.hoisted(() => ({
  fetchKbDetail: vi.fn(),
  fetchKnowledgeBases: vi.fn(),
  uploadDocument: vi.fn(),
  buildKbIndex: vi.fn(),
  deleteDocument: vi.fn(),
  fetchKbTrash: vi.fn(),
  restoreDocument: vi.fn(),
  searchKb: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/api/knowledge', () => ({
  fetchKbDetail: api.fetchKbDetail,
  fetchKnowledgeBases: api.fetchKnowledgeBases,
  uploadDocument: api.uploadDocument,
  buildKbIndex: api.buildKbIndex,
  deleteDocument: api.deleteDocument,
  fetchKbTrash: api.fetchKbTrash,
  restoreDocument: api.restoreDocument,
  searchKb: api.searchKb,
}))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: api.push }) }))
vi.mock('@/components/ui/AppIcon.vue', () => ({ default: { template: '<i />' } }))
vi.mock('@/components/ui/button', () => ({
  Button: { template: '<button v-bind="$attrs"><slot /></button>' },
}))
vi.mock('@/components/ui/dialog', () => ({
  Dialog: { props: ['open'], template: '<div v-if="open"><slot /></div>' },
  DialogContent: { template: '<div><slot /></div>' },
  DialogHeader: { template: '<div><slot /></div>' },
  DialogTitle: { template: '<div><slot /></div>' },
  DialogDescription: { template: '<div><slot /></div>' },
  DialogFooter: { template: '<div><slot /></div>' },
}))
vi.mock('@/components/ui/input', () => ({
  Input: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template:
      '<input v-bind="$attrs" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
}))
vi.mock('@vueuse/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@vueuse/core')>()
  return {
    ...actual,
    useVirtualList: (list: { value: unknown[] }) => ({
      list: computed(() => list.value.map((data, index) => ({ index, data }))),
      containerProps: {},
      wrapperProps: {},
      scrollTo: () => undefined,
    }),
  }
})

const stats = {
  kbId: 'kb-1',
  documentCount: 1,
  chunkCount: 2,
  indexVersionCount: 1,
  documents: { indexed: 1, processing: 0, failed: 0, deleted: 0 },
  indexVersions: [],
  averageChunks: 2.5,
  chunkSize: {
    count: 2,
    avg: 400,
    min: 100,
    max: 700,
    median: 400,
    buckets: [
      { label: '0–300', from: 0, to: 300, count: 1 },
      { label: '300–600', from: 300, to: 600, count: 0 },
      { label: '600–1000', from: 600, to: 1000, count: 1 },
    ],
  },
}

const document = {
  id: 'doc-1',
  knowledgeBaseId: 'kb-1',
  name: '手册.pdf',
  ext: 'pdf',
  status: 'indexed',
  chunkCount: 2,
  charCount: 1200,
  sourceKind: 'pdf-copyable',
  createdAt: '2026-11-20T09:00:00.000Z',
  updatedAt: '2026-11-26T10:00:00.000Z',
}

const document2 = {
  ...document,
  id: 'doc-2',
  name: '规范.md',
  ext: 'md',
  chunkCount: 1,
  charCount: 300,
  sourceKind: 'text',
}

function mountPanel() {
  return mount(KbDetailPanel, {
    props: { kbId: 'kb-1' },
  })
}

function buttonByText(wrapper: ReturnType<typeof mountPanel>, text: string) {
  const buttons = wrapper.findAll('button')
  // 只按精确文案匹配：页头「检索参数」也包含「检索」，用 includes 会误命中禁用按钮。
  const button = buttons.find((item) => item.text().trim() === text)
  if (button === undefined) throw new Error(`未找到按钮：${text}`)
  return button
}

async function pickFile(wrapper: ReturnType<typeof mountPanel>) {
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', {
    value: [new File(['x'], 'a.pdf')],
    configurable: true,
  })
  await input.trigger('change')
}

beforeEach(() => {
  localStorage.clear()
  clearKnowledgeSnapshots()
  vi.clearAllMocks()
  api.fetchKbDetail.mockResolvedValue({ ok: true, stats, documents: [document] })
  api.fetchKnowledgeBases.mockResolvedValue({
    ok: true,
    knowledgeBases: [
      {
        id: 'kb-1',
        name: '库一',
        description: null,
        status: 'active',
        createdAt: '2026-11-20T09:00:00.000Z',
        updatedAt: '2026-11-26T10:00:00.000Z',
      },
    ],
  })
  api.fetchKbTrash.mockResolvedValue({ ok: true, documents: [] })
})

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
