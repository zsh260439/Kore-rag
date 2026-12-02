<template>
  <main class="flex min-h-0 min-w-0 flex-col overflow-hidden">
    <PageHeader :title="conversation.title" />

    <section class="flex min-h-0 flex-1 flex-col">
      <div v-if="empty" class="flex-1 overflow-y-auto pt-1.5">
        <WelcomeView
          :stats="stats"
          :loading="statsLoading"
          :suggestions="welcomeSuggestions"
          @pick="pick"
        />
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
import { computed, inject, onMounted, ref, toRef } from 'vue'
import { fetchConsoleStats } from '../../api/kb-stats'
import { cachedKnowledgeRead, knowledgeCacheKey } from '../../api/knowledge-cache'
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

const stats = ref<{ ready: number | null; chunks: number | null; kbCount: number | null; pending: number | null }>({
  ready: null,
  chunks: null,
  kbCount: null,
  pending: null
})
const statsLoading = ref(true)

/** 首页只读聚合统计，复用 60 秒缓存；失败保留 —，不补假数字。 */
onMounted(async () => {
  try {
    const result = await cachedKnowledgeRead(knowledgeCacheKey('console-stats'), fetchConsoleStats)
    if (!result.ok || result.stats === null) return
    stats.value = {
      ready: result.stats.documents.indexed,
      chunks: result.stats.chunkCount,
      kbCount: result.stats.knowledgeBaseCount,
      pending: result.stats.documents.processing
    }
  } finally {
    statsLoading.value = false
  }
})

function submit() {
  if (!canSend.value) return
  const title = draft.value.trim()
  send(props.conversation.id, draft.value)
  emit('touch')
  if (props.conversation.title === '新会话') emit('rename', title)
}

const { pick } = useSuggestionPick(draft, { submit })
</script>
