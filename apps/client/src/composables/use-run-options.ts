import { ref } from 'vue'
import type { ExecutionMode } from '@kore/share-type'

export interface RunOptionsFeedback {
  toast: (text: string) => void
}

/** Agentic 执行器冻结（T-16）：冻结期 Agentic 入口不可选，客户端只提交 RAG。 */
const AGENTIC_LOCKED = true

/**
 * Composer 执行选项：mode/think 相互独立（SPEC §3.1），切换只影响下一次发送。
 * think 默认开启（D-31）；开关反馈复用瞬态 toast。
 */
export function useRunOptions(feedback: RunOptionsFeedback) {
  const mode = ref<ExecutionMode>('rag')
  const think = ref(true)

  function toggleThink(): void {
    think.value = !think.value
    feedback.toast(think.value ? '深度思考已开启' : '深度思考已关闭')
  }

  return { mode, think, toggleThink, agenticLocked: AGENTIC_LOCKED }
}
