<template>
  <main class="flex min-h-0 min-w-0 flex-col overflow-hidden">
    <PageHeader :title="conversation.title" />

    <section class="flex min-h-0 flex-1 flex-col">
      <div v-if="empty" class="flex-1 overflow-y-auto pt-1.5">
        <WelcomeView :stats="stats" :suggestions="welcomeSuggestions" @pick="pick" />
      </div>
      <MessageTimeline v-else :messages="messages" />

      <div class="px-8 pt-2.5 pb-[18px]">
        <Composer
          v-model="draft"
          :running="running"
          :mode="mode"
          :think="think"
          :agentic-locked="agenticLocked"
          @send="submit"
          @stop="stop"
          @toggle-think="toggleThink"
        />
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, inject, toRef } from 'vue'
import { useRunOptions } from '../../composables/use-run-options'
import { useSuggestionPick } from '../../composables/use-suggestion-pick'
import { useThread } from '../../composables/use-thread'
import type { SidebarConversation } from '../../composables/use-sidebar'
import { welcomeSuggestions } from '../../dev/welcome-fixture'
import PageHeader from '../layout/PageHeader.vue'
import Composer from './Composer.vue'
import MessageTimeline from './MessageTimeline.vue'
import WelcomeView from './WelcomeView.vue'

const props = defineProps<{ conversation: SidebarConversation }>()
const emit = defineEmits<{ rename: [title: string]; touch: [] }>()

let sequence = 0
const messages = toRef(props.conversation, 'messages')
const draft = toRef(props.conversation, 'draft')
const pushToast = inject<(text: string) => void>('toastPush', () => {})
const { mode, think, toggleThink, agenticLocked } = useRunOptions({ toast: pushToast })

const { running, canSend, send, stop } = useThread(
  {
    now: () => new Date().toTimeString().slice(0, 5),
    nextId: () => `m-${(sequence += 1)}`,
    mode,
    think
  },
  messages,
  draft
)

const empty = computed(() => messages.value.length === 0)

/** 统计接 KB 接口前显示 —，不搬 Demo 的假数字。 */
const stats = { ready: null, chunks: null, kbCount: null, pending: null }

function submit() {
  if (!canSend.value) return
  const title = draft.value.trim()
  send(props.conversation.id, draft.value)
  emit('touch')
  if (props.conversation.title === '新会话') emit('rename', title)
}

const { pick } = useSuggestionPick(draft, { submit })
</script>
