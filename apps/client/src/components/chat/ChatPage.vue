<script setup lang="ts">
import { computed, ref } from 'vue'
import { useThread } from '../../composables/use-thread'
import { sampleThread } from '../../dev/sample-thread'
import { welcomeSuggestions } from '../../dev/welcome-fixture'
import PageHeader from '../layout/PageHeader.vue'
import Composer from './Composer.vue'
import MessageTimeline from './MessageTimeline.vue'
import WelcomeView from './WelcomeView.vue'

let sequence = 0
const { messages, draft, running, send, stop } = useThread({
  now: () => new Date().toTimeString().slice(0, 5),
  nextId: () => `m-${(sequence += 1)}`
})

if (new URLSearchParams(window.location.search).get('thread') === 'demo') {
  messages.value.push(...sampleThread)
}

const composer = ref<InstanceType<typeof Composer> | null>(null)
const empty = computed(() => messages.value.length === 0)
const title = computed(() => messages.value.find((message) => message.role === 'user')?.text ?? '新会话')

/** 统计接 KB 接口前显示 —，不搬 Demo 的假数字。 */
const stats = { ready: null, chunks: null, kbCount: null, pending: null }

function pick(question: string) {
  draft.value = question
  composer.value?.focus()
}
</script>

<template>
  <main class="flex min-w-0 flex-col">
    <PageHeader :title="title" />

    <section class="flex min-h-0 flex-1 flex-col">
      <div v-if="empty" class="flex-1 overflow-y-auto pt-1.5">
        <WelcomeView :stats="stats" :suggestions="welcomeSuggestions" @pick="pick" />
      </div>
      <MessageTimeline v-else :messages="messages" />

      <div class="px-8 pt-2.5 pb-[18px]">
        <Composer ref="composer" v-model="draft" :running="running" @send="send(draft)" @stop="stop" />
      </div>
    </section>
  </main>
</template>
