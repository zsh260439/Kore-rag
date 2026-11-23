import type { Ref } from 'vue'

export interface SuggestionPickActions {
  submit: () => void
}

/** 推荐问题联动：填入草稿后经现有发送链路立即发送，与手输发送同链路。 */
export function useSuggestionPick(draft: Ref<string>, actions: SuggestionPickActions) {
  function pick(question: string): void {
    draft.value = question
    actions.submit()
  }

  return { pick }
}
