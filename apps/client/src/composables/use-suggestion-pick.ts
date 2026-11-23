import type { Ref } from 'vue'

export interface SuggestionPickActions {
  focus: () => void
  submit: () => void
}

/** 推荐问题联动：只写入会话草稿并请求输入区聚焦，不触发发送或检索。 */
export function useSuggestionPick(draft: Ref<string>, actions: SuggestionPickActions) {
  function pick(question: string): void {
    draft.value = question
    actions.focus()
  }

  return { pick }
}
