// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import KbListPanel from './KbListPanel.vue'
import { clearKnowledgeSnapshots } from '@/api/knowledge-cache'
import { resolveBaseUrl } from '@/api/chat-transport'

const api = vi.hoisted(() => ({
  fetchKnowledgeBases: vi.fn(),
  fetchKbStats: vi.fn(),
  buildKbIndex: vi.fn(),
  createKnowledgeBase: vi.fn(),
  deleteKnowledgeBase: vi.fn(),
  updateKnowledgeBase: vi.fn(),
  fetchConsoleStats: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/api/knowledge', () => ({
  fetchKnowledgeBases: api.fetchKnowledgeBases,
  fetchKbStats: api.fetchKbStats,
  buildKbIndex: api.buildKbIndex,
  createKnowledgeBase: api.createKnowledgeBase,
  deleteKnowledgeBase: api.deleteKnowledgeBase,
  updateKnowledgeBase: api.updateKnowledgeBase,
}))
vi.mock('@/api/kb-stats', () => ({ fetchConsoleStats: api.fetchConsoleStats }))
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
      '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
}))

const kb = (id: string, name: string) => ({
  id,
  name,
  description: null,
  status: 'active',
  createdAt: '2026-11-20T09:00:00.000Z',
  updatedAt: '2026-11-26T10:00:00.000Z',
})

const overview = {
  knowledgeBaseCount: 2,
  documentCount: 3,
  chunkCount: 6,
  indexVersionCount: 1,
  documents: { indexed: 3, processing: 0, failed: 0 },
  generatedAt: '2026-11-29T06:30:46.373Z',
}

const kbStats = {
  kbId: 'kb-1',
  documentCount: 3,
  chunkCount: 6,
  indexVersionCount: 1,
  documents: { indexed: 3, processing: 0, failed: 0, deleted: 0 },
  indexVersions: [],
}

function mountPanel() {
  return mount(KbListPanel, {
    global: {
      config: {
        errorHandler: (error) => {
          throw error
        },
      },
    },
  })
}

function buttonByText(wrapper: ReturnType<typeof mountPanel>, text: string) {
  const button = wrapper.findAll('button').find((item) => item.text().trim() === text)
  if (button === undefined) throw new Error(`未找到按钮：${text}`)
  return button
}

beforeEach(() => {
  vi.clearAllMocks()
  clearKnowledgeSnapshots()
  localStorage.clear()
  api.fetchKnowledgeBases.mockResolvedValue({ ok: true, knowledgeBases: [kb('kb-1', '库一'), kb('kb-2', '库二')] })
  api.fetchKbStats.mockResolvedValue(null)
  api.fetchConsoleStats.mockResolvedValue({ ok: true, stats: overview })
})

describe('KBLIST-001 全部重建', () => {
  it('逐库调用构建，成功与失败分别提示；有成功就回读列表', async () => {
    api.buildKbIndex
      .mockResolvedValueOnce({
        ok: true,
        indexVersionId: 'iv-1',
        label: 'kore-v1',
        documentCount: 2,
        chunkCount: 2,
        status: 'ready',
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 501,
        code: 'INDEX_BUILD_PENDING',
        message: '管线未接入',
      })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '全部重建').trigger('click')
    await flushPromises()

    expect(api.buildKbIndex.mock.calls.map((call) => call[0])).toEqual(['kb-1', 'kb-2'])
    expect(api.push).toHaveBeenCalledWith('索引 kore-v1 已构建：2 个文档 / 2 个分块')
    expect(api.push).toHaveBeenCalledWith('索引构建未开放：管线未接入')
    expect(api.fetchKnowledgeBases).toHaveBeenCalledTimes(2)
  })

  it('全部构建 ready 时才刷新列表', async () => {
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

    await buttonByText(wrapper, '全部重建').trigger('click')
    await flushPromises()

    expect(api.fetchKnowledgeBases).toHaveBeenCalledTimes(2)
  })

  it('刷新后从本地记录继续剩余知识库，不重复已完成的', async () => {
    localStorage.setItem(
      `ui:kb-rebuild-all|${resolveBaseUrl()}`,
      JSON.stringify({
        ids: ['kb-1', 'kb-2'],
        done: ['kb-1'],
        startedAt: '2026-12-02T00:00:00.000Z',
      }),
    )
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

    await buttonByText(wrapper, '继续重建（1）').trigger('click')
    await flushPromises()

    expect(api.buildKbIndex.mock.calls.map((call) => call[0])).toEqual(['kb-2'])
  })

  it('全部重建过程中显示进度与当前知识库，不再静默', async () => {
    let release: (value: unknown) => void = () => {}
    api.buildKbIndex
      .mockImplementationOnce(
        () =>
          new Promise((done) => {
            release = done as (value: unknown) => void
          }),
      )
      .mockResolvedValue({
        ok: true,
        indexVersionId: 'iv-1',
        label: 'kore-v1',
        documentCount: 1,
        chunkCount: 2,
        status: 'ready',
      })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '全部重建').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('全部重建 0/2')
    expect(wrapper.text()).toContain('当前：库一')
    expect(wrapper.text()).toContain('正在重建…')

    release({
      ok: true,
      indexVersionId: 'iv-1',
      label: 'kore-v1',
      documentCount: 1,
      chunkCount: 2,
      status: 'ready',
    })
    await flushPromises()
  })

  it('接口成功但状态 failed 时也回读，避免列表与库内真实状态脱节', async () => {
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

    await buttonByText(wrapper, '全部重建').trigger('click')
    await flushPromises()

    expect(api.push).toHaveBeenCalledWith('索引 kore-v1 构建未完成：1 个文档 / 2 个分块')
    expect(api.fetchKnowledgeBases).toHaveBeenCalledTimes(2)
  })

  it('全部失败时不刷新列表', async () => {
    api.buildKbIndex.mockResolvedValue({
      ok: false,
      status: 501,
      code: 'INDEX_BUILD_PENDING',
      message: '管线未接入',
    })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '全部重建').trigger('click')
    await flushPromises()

    expect(api.fetchKnowledgeBases).toHaveBeenCalledTimes(1)
  })
})

describe('KBLIST-002 删除知识库', () => {
  it('删除失败时保留确认弹窗并提示，不刷新列表', async () => {
    api.deleteKnowledgeBase.mockResolvedValue({
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      message: '知识库或文档不存在',
    })
    const wrapper = mountPanel()
    await flushPromises()

    await wrapper.find('[aria-label="删除知识库"]').trigger('click')
    await buttonByText(wrapper, '删除').trigger('click')
    await flushPromises()

    expect(api.push).toHaveBeenCalledWith('操作失败：知识库或文档不存在')
    expect(api.fetchKnowledgeBases).toHaveBeenCalledTimes(1)
    expect(wrapper.findAll('button').some((item) => item.text().trim() === '删除')).toBe(true)
  })
})

describe('KBLIST-003 加载失败态', () => {
  it('列表失败时显示失败与重试，不显示空库文案', async () => {
    api.fetchKnowledgeBases.mockResolvedValue({ ok: false, knowledgeBases: [] })
    const wrapper = mountPanel()
    await flushPromises()

    await vi.waitFor(() => expect(wrapper.text()).toContain('知识库加载失败'))
    expect(wrapper.text()).not.toContain('暂无知识库')
    expect(wrapper.text()).not.toContain('暂无索引活动')
  })

  it('列表请求未返回时显示加载态，不提前显示空库', async () => {
    let resolveList: (value: unknown) => void = () => undefined
    api.fetchKnowledgeBases.mockReturnValue(
      new Promise((resolve) => {
        resolveList = resolve
      }),
    )
    const wrapper = mountPanel()
    await Promise.resolve()

    expect(wrapper.text()).toContain('正在加载知识库')
    expect(wrapper.text()).not.toContain('暂无知识库')

    resolveList({ ok: true, knowledgeBases: [] })
    await flushPromises()
    expect(wrapper.text()).not.toContain('正在加载知识库')
  })

  it('列表为空时显示空态，不显示加载失败', async () => {
    api.fetchKnowledgeBases.mockResolvedValue({ ok: true, knowledgeBases: [] })
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('暂无知识库')
    expect(wrapper.text()).not.toContain('知识库加载失败')
  })

  it('失败后点击重试会重新请求并恢复列表', async () => {
    api.fetchKnowledgeBases
      .mockResolvedValueOnce({ ok: false, knowledgeBases: [] })
      .mockResolvedValueOnce({ ok: true, knowledgeBases: [kb('kb-1', '库一')] })
    const wrapper = mountPanel()
    await flushPromises()

    await vi.waitFor(() => expect(wrapper.text()).toContain('知识库加载失败'))
    await buttonByText(wrapper, '重试').trigger('click')
    await flushPromises()

    expect(api.fetchKnowledgeBases).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('库一')
  })

  it('统计失败时显示失败提示，不伪装成暂无活动', async () => {
    api.fetchConsoleStats.mockResolvedValue({ ok: false, stats: null })
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('统计加载失败')
    expect(wrapper.text()).not.toContain('暂无索引活动')
  })

  it('仅总览统计失败时显示警告', async () => {
    api.fetchConsoleStats.mockResolvedValue({ ok: false, stats: null })
    api.fetchKbStats.mockResolvedValue(kbStats)
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('统计加载失败')
  })

  it('仅单个知识库统计失败时显示警告', async () => {
    api.fetchKbStats.mockImplementation(async (id: string) =>
      id === 'kb-1' ? kbStats : null,
    )
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('统计加载失败')
  })

  it('全部统计正常时不显示警告', async () => {
    api.fetchKbStats.mockResolvedValue(kbStats)
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).not.toContain('统计加载失败')
  })

  it('统计警告上的重试会重新请求并清除警告', async () => {
    api.fetchConsoleStats
      .mockResolvedValueOnce({ ok: false, stats: null })
      .mockResolvedValueOnce({ ok: true, stats: overview })
    api.fetchKbStats.mockResolvedValue(kbStats)
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('统计加载失败')
    await buttonByText(wrapper, '重试').trigger('click')
    await flushPromises()

    expect(api.fetchConsoleStats).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('统计加载失败')
  })
})

describe('KBLIST-004 描述字段', () => {
  it('创建时提交去空白的描述', async () => {
    api.createKnowledgeBase.mockResolvedValue({ ok: true, knowledgeBase: kb('kb-3', '库三') })
    const wrapper = mountPanel()
    await flushPromises()

    await buttonByText(wrapper, '新建知识库').trigger('click')
    await wrapper.find('#kb-name').setValue('库三')
    await wrapper.find('#kb-desc').setValue('  冷链接口规范  ')
    await buttonByText(wrapper, '创建').trigger('click')
    await flushPromises()

    expect(api.createKnowledgeBase).toHaveBeenCalledWith('库三', '冷链接口规范')
  })

  it('编辑时回填描述并以 PATCH 提交', async () => {
    api.fetchKnowledgeBases.mockResolvedValue({
      ok: true,
      knowledgeBases: [{ ...kb('kb-1', '库一'), description: '旧描述' }],
    })
    api.updateKnowledgeBase.mockResolvedValue({ ok: true, knowledgeBase: kb('kb-1', '库一') })
    const wrapper = mountPanel()
    await flushPromises()

    await wrapper.find('[aria-label="编辑知识库"]').trigger('click')
    expect((wrapper.find('#kb-desc').element as HTMLTextAreaElement).value).toBe('旧描述')
    await wrapper.find('#kb-desc').setValue('新描述')
    await buttonByText(wrapper, '保存').trigger('click')
    await flushPromises()

    expect(api.updateKnowledgeBase).toHaveBeenCalledWith('kb-1', { name: '库一', description: '新描述' })
  })

  it('无描述时展示占位文案，有描述时展示真实内容', async () => {
    api.fetchKnowledgeBases.mockResolvedValue({
      ok: true,
      knowledgeBases: [
        kb('kb-1', '库一'),
        { ...kb('kb-2', '库二'), description: '真实描述' },
      ],
    })
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('暂无描述')
    expect(wrapper.text()).toContain('真实描述')
  })
})

describe('KBLIST-005 指标口径', () => {
  it('平均分块与就绪率不由前端计算', async () => {
    api.fetchKnowledgeBases.mockResolvedValue({ ok: true, knowledgeBases: [kb('kb-1', '库一')] })
    api.fetchKbStats.mockResolvedValue({
      kbId: 'kb-1',
      documentCount: 3,
      chunkCount: 10,
      indexVersionCount: 1,
      documents: { indexed: 2, processing: 1, failed: 0, deleted: 0 },
      indexVersions: [],
    })
    const wrapper = mountPanel()
    await flushPromises()

    expect(wrapper.text()).toContain('平均 — 块/文档')
    expect(wrapper.text()).toContain('— 就绪')
    expect(wrapper.text()).not.toContain('平均 3 块/文档')
    expect(wrapper.text()).not.toContain('67% 就绪')
  })

  it('再次进入列表路由直接用上次快照渲染，不重新请求也不闪加载态', async () => {
    const first = mount(KbListPanel)
    await flushPromises()
    expect(api.fetchKnowledgeBases).toHaveBeenCalledTimes(1)
    first.unmount()

    const second = mount(KbListPanel)
    await flushPromises()

    expect(api.fetchKnowledgeBases).toHaveBeenCalledTimes(1)
    expect(api.fetchConsoleStats).toHaveBeenCalledTimes(1)
    expect(second.text()).toContain('库一')
    expect(second.text()).not.toContain('正在加载知识库')
    second.unmount()
  })
})
