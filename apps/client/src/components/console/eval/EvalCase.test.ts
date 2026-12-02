// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import EvalCase from './EvalCase.vue'
import { pageMeta } from './eval-pages'

const api = vi.hoisted(() => ({ fetchEvalCase: vi.fn() }))

vi.mock('@/api/eval', () => ({ fetchEvalCase: api.fetchEvalCase }))

const row = {
  id: 'SMK-001',
  question: '沉降报警值是多少？',
  kind: 'fact' as const,
  score: null,
  passed: null
}

const detail = {
  ...row,
  answer: '报警值为 20 毫米。',
  why: '',
  datasetLabel: 'v1',
  taskId: '',
  runId: null,
  answerKind: 'answer' as const,
  spans: [],
  evidence: []
}

beforeEach(() => {
  vi.clearAllMocks()
  api.fetchEvalCase.mockResolvedValue(detail)
})

describe('EVAL-CASE-001 未评测状态', () => {
  it('passed=null 显示待判定，不伪装成成功', async () => {
    const wrapper = mount(EvalCase, {
      props: { meta: pageMeta('case'), cases: [row] }
    })
    await flushPromises()

    expect(api.fetchEvalCase).toHaveBeenCalledWith('SMK-001', undefined)
    expect(wrapper.text()).toContain('待判定')
    expect(wrapper.text()).not.toContain('成功')
    expect(wrapper.text()).not.toContain('在链路追踪中查看')
    expect(wrapper.text()).toContain('当前 Case 没有返回检索证据')
    expect(wrapper.text()).not.toContain('拒答类用例按策略直接拒答')
    expect(wrapper.text()).toContain('模型回答')
    const rowButton = wrapper.findAll('aside button').find((item) => item.text().includes('SMK-001'))
    expect(rowButton).toBeDefined()
    expect(rowButton!.text()).not.toContain('失败')
    expect(wrapper.text()).toContain('报警值为 20 毫米。')
    expect(wrapper.text()).toContain('—')
  })

  it('score 缺字段时显示「—」，不触发 undefined.toFixed', async () => {
    const rowWithoutScore: Record<string, unknown> = { ...row }
    delete rowWithoutScore.score
    const detailWithoutScore: Record<string, unknown> = { ...detail }
    delete detailWithoutScore.score
    api.fetchEvalCase.mockResolvedValue(detailWithoutScore)

    const wrapper = mount(EvalCase, {
      props: { meta: pageMeta('case'), cases: [rowWithoutScore as never] }
    })
    await flushPromises()

    expect(wrapper.text()).toContain('—')
  })

  it('切 run 后按 taskId 重新取详情，避免沿用上一次 run 的分数', async () => {
    const wrapper = mount(EvalCase, {
      props: { meta: pageMeta('case'), cases: [row], taskId: 'E-1041' }
    })
    await flushPromises()
    expect(api.fetchEvalCase).toHaveBeenCalledWith('SMK-001', 'E-1041')

    await wrapper.setProps({ taskId: 'E-1042' })
    await flushPromises()
    expect(api.fetchEvalCase).toHaveBeenCalledWith('SMK-001', 'E-1042')
    expect(api.fetchEvalCase).toHaveBeenCalledTimes(2)
  })
})
