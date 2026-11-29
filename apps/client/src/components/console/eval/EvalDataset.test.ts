// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import EvalDataset from './EvalDataset.vue'
import { pageMeta } from './eval-pages'

const api = vi.hoisted(() => ({
  importEvalCases: vi.fn(),
  refreshDatasets: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/api/eval', () => ({ importEvalCases: api.importEvalCases }))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: api.push }) }))
vi.mock('@/components/ui/dialog', () => ({
  Dialog: { props: ['open'], template: '<div v-if="open"><slot /></div>' },
  DialogContent: { template: '<div><slot /></div>' }
}))
vi.mock('./eval-store', () => ({ refreshDatasets: api.refreshDatasets }))

const dataset = {
  id: 'ds-4',
  label: 'v4',
  name: '回归 30 题',
  caseCount: 30,
  factCount: 18,
  multiCount: 7,
  refusalCount: 5,
  source: 'seed',
  goldFactCount: 30,
  judgeMethod: 'judge + fact 覆盖',
  current: true,
  createdAt: '2026-11-19T14:06:00+08:00'
}

function mountPanel() {
  return mount(EvalDataset, {
    props: { meta: pageMeta('dataset'), datasets: [dataset] },
    global: {
      config: {
        errorHandler: (error) => {
          throw error
        }
      }
    }
  })
}

function buttonByText(wrapper: ReturnType<typeof mountPanel>, text: string) {
  const button = wrapper.findAll('button').find((item) => item.text().trim() === text)
  if (button === undefined) throw new Error(`未找到按钮：${text}`)
  return button
}

async function openAndFill(name: string, body: string) {
  const wrapper = mountPanel()
  ;(wrapper.vm as unknown as { openImport: () => void }).openImport()
  await flushPromises()
  await wrapper.find('input[aria-label="数据集名称"]').setValue(name)
  await wrapper.find('textarea[aria-label="用例 JSONL"]').setValue(body)
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  api.importEvalCases.mockResolvedValue({ ok: true, id: 'ds-5', label: 'v5' })
  api.refreshDatasets.mockResolvedValue(undefined)
})

describe('EVAL-DATASET-001 导入用例', () => {
  it('填写名称与 JSONL 后调用真实导入端点，成功后关闭并清空', async () => {
    const wrapper = await openAndFill(
      '手工回归',
      [
        '{"key":"X1","question":"告警如何分级？","kind":"fact"}',
        '{"key":"X2","question":"跨库对比","kind":"multi"}'
      ].join('\n')
    )
    await buttonByText(wrapper, '导入').trigger('click')
    await flushPromises()

    expect(api.importEvalCases).toHaveBeenCalledWith({
      name: '手工回归',
      cases: [
        {
          key: 'X1',
          question: '告警如何分级？',
          kind: 'fact',
          answer: '',
          score: null,
          passed: null,
          why: '',
          evidence: []
        },
        {
          key: 'X2',
          question: '跨库对比',
          kind: 'multi',
          answer: '',
          score: null,
          passed: null,
          why: '',
          evidence: []
        }
      ]
    })
    expect(api.refreshDatasets).toHaveBeenCalledTimes(1)
    expect(wrapper.find('textarea[aria-label="用例 JSONL"]').exists()).toBe(false)
    expect(api.push).toHaveBeenCalledWith('已导入 v5')

    ;(wrapper.vm as unknown as { openImport: () => void }).openImport()
    await flushPromises()
    expect((wrapper.find('textarea[aria-label="用例 JSONL"]').element as HTMLTextAreaElement).value).toBe('')
    expect((wrapper.find('input[aria-label="数据集名称"]').element as HTMLInputElement).value).toBe('')
  })

  it('空 JSONL 不发请求', async () => {
    const wrapper = await openAndFill('空', '  \n ')
    await buttonByText(wrapper, '导入').trigger('click')
    await flushPromises()

    expect(api.importEvalCases).not.toHaveBeenCalled()
    expect(api.push).toHaveBeenCalledWith('用例 JSONL 不能为空')
  })

  it('非法 JSON 不发请求', async () => {
    const wrapper = await openAndFill('坏', '{oops')
    await buttonByText(wrapper, '导入').trigger('click')
    await flushPromises()

    expect(api.importEvalCases).not.toHaveBeenCalled()
    expect(api.push).toHaveBeenCalledWith('第 1 行不是合法 JSON')
  })

  it('JSON null 行不发请求且不抛异常', async () => {
    const wrapper = await openAndFill('空对象', 'null')
    await buttonByText(wrapper, '导入').trigger('click')
    await flushPromises()

    expect(api.importEvalCases).not.toHaveBeenCalled()
    expect(api.push).toHaveBeenCalledWith('第 1 行缺少 question 或 kind 非法')
  })

  it('kind 非法不发请求', async () => {
    const wrapper = await openAndFill('坏 kind', '{"key":"X1","question":"q","kind":"bogus"}')
    await buttonByText(wrapper, '导入').trigger('click')
    await flushPromises()

    expect(api.importEvalCases).not.toHaveBeenCalled()
    expect(api.push).toHaveBeenCalledWith('第 1 行缺少 question 或 kind 非法')
  })

  it('服务端拒绝时展示原因且不刷新', async () => {
    api.importEvalCases.mockResolvedValue({
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'name 不能为空，cases 不能为空'
    })
    const wrapper = await openAndFill('', '{"key":"X1","question":"q","kind":"fact"}')
    await buttonByText(wrapper, '导入').trigger('click')
    await flushPromises()

    expect(api.refreshDatasets).not.toHaveBeenCalled()
    expect(api.push).toHaveBeenCalledWith('name 不能为空，cases 不能为空')
  })
})

describe('EVAL-DATASET-002 真实字段占位', () => {
  it('gold facts 未登记时显示 —，不显示 0 条', () => {
    const wrapper = mount(EvalDataset, {
      props: {
        meta: pageMeta('dataset'),
        datasets: [{ ...dataset, goldFactCount: 0 }]
      }
    })
    expect(wrapper.text()).toMatch(/gold facts\s*—/)
    expect(wrapper.text()).not.toMatch(/gold facts\s*0 条/)
  })

  it('gold facts 有值时显示真实条数', () => {
    const wrapper = mount(EvalDataset, {
      props: {
        meta: pageMeta('dataset'),
        datasets: [{ ...dataset, goldFactCount: 30 }]
      }
    })
    expect(wrapper.text()).toMatch(/gold facts\s*30 条/)
  })
})
