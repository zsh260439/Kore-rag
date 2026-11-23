import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useSuggestionPick } from './use-suggestion-pick'

function setup() {
  const draft = ref('')
  const focus = vi.fn()
  const submit = vi.fn()
  const { pick } = useSuggestionPick(draft, { focus, submit })
  return { draft, focus, submit, pick }
}

describe('WELCOME-PICK-001 推荐问题填入草稿', () => {
  it('点击推荐问题把问题原样写入会话草稿', () => {
    const { draft, pick } = setup()

    pick('偏差发生后的首次处置时限是多久？')

    expect(draft.value).toBe('偏差发生后的首次处置时限是多久？')
  })

  it('填入后请求输入区聚焦', () => {
    const { focus, pick } = setup()

    pick('异常放行需要哪些人签字？')

    expect(focus).toHaveBeenCalledTimes(1)
  })

  it('只填入草稿，不触发发送或检索', () => {
    const { submit, pick } = setup()

    pick('索引重建后，旧版本的引用还能打开吗？')

    expect(submit).not.toHaveBeenCalled()
  })
})
