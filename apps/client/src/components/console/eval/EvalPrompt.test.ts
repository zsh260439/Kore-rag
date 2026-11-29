// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import EvalPrompt from './EvalPrompt.vue'
import { pageMeta } from './eval-pages'

vi.mock('@/api/eval', () => ({
  saveEvalPrompt: vi.fn(),
  rollbackEvalPrompt: vi.fn()
}))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: vi.fn() }) }))
vi.mock('./eval-store', () => ({ refreshPrompts: vi.fn() }))

const prompt = {
  key: 'answer',
  name: '答案生成',
  note: '默认模板',
  version: 'v2',
  body: '问题：{{question}}\n上下文：{{context}}',
  variables: [
    { key: 'question', value: 'P1 告警响应时限' },
    { key: 'context', value: '' }
  ],
  history: [
    { label: 'v2', createdAt: '2026-11-29T10:00:00+08:00' },
    { label: 'v1', createdAt: '2026-11-28T10:00:00+08:00' }
  ]
}

describe('EVAL-PROMPT-001 预览口径', () => {
  it('预览使用数据库变量值，不标注为假数据', async () => {
    const wrapper = mount(EvalPrompt, {
      props: { meta: pageMeta('prompt'), prompts: [prompt] }
    })
    await flushPromises()

    expect(wrapper.text()).toContain('变量预览')
    expect(wrapper.text()).not.toContain('假数据')
    expect(wrapper.text()).toContain('P1 告警响应时限')
    expect(wrapper.text()).toContain('∅ context')
  })
})
