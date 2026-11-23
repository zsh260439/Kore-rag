import { computed, ref, type Ref } from 'vue'
import type { ThreadMessage } from '../types/thread'

export interface ThreadOptions {
  now: () => string
  nextId: () => string
}

/**
 * 会话态：只做本地插入与停止，不伪造回答、不模拟流式。
 * 接后端后 send 改为创建 run，按事件流更新同一条助手消息。
 */
export function useThread(
  options: ThreadOptions,
  messages: Ref<ThreadMessage[]> = ref<ThreadMessage[]>([]),
  draft: Ref<string> = ref('')
) {
  const running = computed(() => messages.value.some((message) => message.status === 'run'))
  const canSend = computed(() => draft.value.trim() !== '' && !running.value)

  function send(text: string) {
    const query = text.trim()
    if (!query || running.value) return

    const id = options.nextId()
    const at = options.now()
    messages.value.push({ id: `${id}-u`, role: 'user', at, text: query, status: 'ok' })
    messages.value.push({
      id: `${id}-a`,
      role: 'assistant',
      at,
      text: '',
      status: 'run',
      process: { kind: 'dots', narrative: '', hasAnswerDelta: false }
    })
    draft.value = ''
  }

  function stop() {
    const active = messages.value.find((message) => message.status === 'run')
    if (active) active.status = 'stopped'
  }

  return { messages, draft, running, canSend, send, stop }
}
