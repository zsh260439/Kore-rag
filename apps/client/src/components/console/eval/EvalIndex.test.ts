// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import EvalIndex from './EvalIndex.vue'
import { pageMeta } from './eval-pages'

const api = vi.hoisted(() => ({
  createEvalIndexVersion: vi.fn(),
  setEvalIndexCurrent: vi.fn(),
  refreshIndexVersions: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/api/eval', () => ({
  createEvalIndexVersion: api.createEvalIndexVersion,
  setEvalIndexCurrent: api.setEvalIndexCurrent
}))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: api.push }) }))
vi.mock('@/components/ui/dialog', () => ({
  Dialog: { props: ['open'], template: '<div v-if="open"><slot /></div>' },
  DialogContent: { template: '<div><slot /></div>' }
}))
vi.mock('./eval-store', () => ({ refreshIndexVersions: api.refreshIndexVersions }))

const version = {
  id: 'idx-7',
  label: 'v7',
  embedding: 'Qwen3-Embedding-0.6B',
  dimensions: 1024,
  chunkSize: 420,
  overlap: 60,
  splitter: 'section',
  documentCount: 30,
  chunkCount: 1284,
  storageBytes: 1_932_735_283,
  status: 'ok' as 'ok' | 'dirty' | 'err',
  current: true,
  createdAt: '2026-11-19T15:58:00+08:00'
}

function mountPanel(versions: Array<typeof version>) {
  return mount(EvalIndex, {
    props: { meta: pageMeta('index'), versions },
    global: {
      config: {
        errorHandler: (error) => {
          throw error
        }
      }
    }
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  api.refreshIndexVersions.mockResolvedValue(undefined)
})

describe('EVAL-INDEX-001 索引弹窗真实口径', () => {
  it('无当前索引时规模与存储显示 —，不预填种子参数', async () => {
    const wrapper = mountPanel([])
    ;(wrapper.vm as unknown as { openRebuild: () => void }).openRebuild()
    await flushPromises()

    expect(wrapper.text()).toMatch(/存储\s*—/)
    expect(wrapper.text()).toMatch(/影响文档\s*—/)
    expect(wrapper.text()).toMatch(/耗时\s*—/)
    const button = wrapper.findAll('button').find((item) => item.text().includes('创建并设为当前'))
    expect(button).toBeDefined()
    expect(button?.attributes('disabled')).toBeDefined()
    const inputs = wrapper.findAll('input')
    expect(inputs.map((item) => (item.element as HTMLInputElement).value)).toEqual(['', '', '', '', ''])
  })

  it('有当前索引时展示真实规模，耗时与费用保持 —', async () => {
    const wrapper = mountPanel([version])
    ;(wrapper.vm as unknown as { openRebuild: () => void }).openRebuild()
    await flushPromises()

    expect(wrapper.text()).toMatch(/存储\s*1\.8 GB/)
    expect(wrapper.text()).toMatch(/影响文档\s*30 篇/)
    expect(wrapper.text()).toMatch(/当前 chunk\s*1284/)
    expect(wrapper.text()).toMatch(/费用\s*—/)
    const button = wrapper.findAll('button').find((item) => item.text().includes('创建并设为当前'))
    expect(button).toBeDefined()
    expect(button?.attributes('disabled')).toBeUndefined()
  })

  it('当前参数非法时禁用创建', async () => {
    const wrapper = mountPanel([version])
    ;(wrapper.vm as unknown as { openRebuild: () => void }).openRebuild()
    await flushPromises()

    const dimensions = wrapper.findAll('input')[2]
    await dimensions.setValue('0')
    const button = wrapper.findAll('button').find((item) => item.text().includes('创建并设为当前'))
    expect(button?.attributes('disabled')).toBeDefined()
  })

  it('dirty 索引不展示 0 规模，避免把未构建当成 0 篇/0 chunk', async () => {
    const wrapper = mountPanel([{ ...version, status: 'dirty', documentCount: 0, chunkCount: 0, storageBytes: 0 }])
    ;(wrapper.vm as unknown as { openRebuild: () => void }).openRebuild()
    await flushPromises()

    const text = wrapper.text()
    expect(text).toMatch(/存储\s*—/)
    expect(text).toMatch(/影响文档\s*—/)
    expect(text).toMatch(/当前 chunk\s*—/)
  })
})
