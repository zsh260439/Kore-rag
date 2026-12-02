// @vitest-environment happy-dom
import { vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed } from 'vue'
import KbDetailPanel from './KbDetailPanel.vue'
import { clearKnowledgeSnapshots } from '@/api/knowledge-cache'

const apiMock = vi.hoisted(() => ({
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

export const api = apiMock
vi.mock('@/api/knowledge', () => ({
  fetchKbDetail: apiMock.fetchKbDetail,
  fetchKnowledgeBases: apiMock.fetchKnowledgeBases,
  uploadDocument: apiMock.uploadDocument,
  buildKbIndex: apiMock.buildKbIndex,
  deleteDocument: apiMock.deleteDocument,
  fetchKbTrash: apiMock.fetchKbTrash,
  restoreDocument: apiMock.restoreDocument,
  searchKb: apiMock.searchKb,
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

export const stats = {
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

export const document = {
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

export const document2 = {
  ...document,
  id: 'doc-2',
  name: '规范.md',
  ext: 'md',
  chunkCount: 1,
  charCount: 300,
  sourceKind: 'text',
}

export function mountPanel() {
  return mount(KbDetailPanel, {
    props: { kbId: 'kb-1' },
  })
}

export function buttonByText(wrapper: ReturnType<typeof mountPanel>, text: string) {
  const buttons = wrapper.findAll('button')
  // 只按精确文案匹配：页头「检索参数」也包含「检索」，用 includes 会误命中禁用按钮。
  const button = buttons.find((item) => item.text().trim() === text)
  if (button === undefined) throw new Error(`未找到按钮：${text}`)
  return button
}

export async function pickFile(wrapper: ReturnType<typeof mountPanel>) {
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', {
    value: [new File(['x'], 'a.pdf')],
    configurable: true,
  })
  await input.trigger('change')
}

export function resetApi(): void {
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
}


