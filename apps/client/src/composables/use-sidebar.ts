import { computed, ref } from 'vue'
import type { ThreadMessage } from '../types/thread'

export type SidebarView = 'chat' | 'kb' | 'trace' | 'eval' | 'set'

export interface SidebarConversation {
  id: string
  title: string
  group: string
  messages: ThreadMessage[]
  draft: string
}

export interface SidebarOptions {
  nextId: () => string
}

/** 侧栏状态：视图切换与真实本地会话共用一份事实源，不预置静态样例。 */
export function useSidebar(options: SidebarOptions) {
  function newConversation(): SidebarConversation {
    return { id: options.nextId(), title: '新会话', group: '今天', messages: [], draft: '' }
  }

  const initial = newConversation()
  const view = ref<SidebarView>('chat')
  const conversations = ref<SidebarConversation[]>([initial])
  const active = ref<SidebarConversation>(initial)
  const query = ref('')
  const collapsed = ref(false)
  const filtered = computed(() => {
    const keyword = query.value.trim().toLowerCase()
    if (!keyword) return conversations.value
    return conversations.value.filter((item) => item.title.toLowerCase().includes(keyword))
  })

  function go(next: SidebarView) {
    view.value = next
  }

  function toggleCollapsed() {
    collapsed.value = !collapsed.value
  }

  function create() {
    const conversation = newConversation()
    conversations.value.unshift(conversation)
    active.value = conversation
    query.value = ''
    view.value = 'chat'
  }

  function select(id: string) {
    const target = conversations.value.find((item) => item.id === id)
    if (!target) return
    active.value = target
    query.value = ''
    view.value = 'chat'
  }

  function remove(id: string) {
    const index = conversations.value.findIndex((item) => item.id === id)
    if (index === -1) return
    conversations.value.splice(index, 1)
    if (active.value.id !== id) return
    if (conversations.value.length > 0) {
      active.value = conversations.value[0]
      return
    }
    create()
  }

  function renameActive(title: string) {
    const trimmed = title.trim()
    if (!trimmed) return
    active.value.title = trimmed.slice(0, 40)
  }

  return { view, conversations, active, query, collapsed, filtered, go, toggleCollapsed, create, select, remove, renameActive }
}