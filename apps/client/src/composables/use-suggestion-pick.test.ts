import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useSuggestionPick } from './use-suggestion-pick'

function setup() {
  const draft = ref('')
  const submit = vi.fn()
  const { pick } = useSuggestionPick(draft, { submit })
  return { draft, submit, pick }
}

describe('WELCOME-PICK-001 推荐问题点击即发送', () => {
  it('点击推荐问题把问题原样写入会话草稿', () => {
    const { draft, pick } = setup()

    pick('偏差发生后的首次处置时限是多久？')

    expect(draft.value).toBe('偏差发生后的首次处置时限是多久？')
  })

  it('填入草稿后经现有发送链路立即发送，submit 调用一次', () => {
    const { draft, submit, pick } = setup()

    pick('索引重建后，旧版本的引用还能打开吗？')

    expect(draft.value).toBe('索引重建后，旧版本的引用还能打开吗？')
    expect(submit).toHaveBeenCalledTimes(1)
  })
})
