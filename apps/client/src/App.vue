<template>
  <div
    class="grid h-full overflow-hidden bg-bg"
    :class="view === 'eval' ? 'grid-cols-1' : 'grid-cols-[236px_minmax(0,1fr)]'"
  >
    <AppSidebar
      v-if="view !== 'eval'"
      v-model:query="query"
      :view="view"
      :conversations="filtered"
      :active-id="active.id"
      @navigate="go"
      @new="create"
      @select="select"
      @remove="remove"
    />

    <ChatPage
      v-if="view === 'chat'"
      :key="active.id"
      :conversation="active"
      @rename="renameActive"
    />
    <WorkspacePage v-else-if="view === 'kb'" view="kb" />
    <WorkspacePage v-else-if="view === 'trace'" view="trace" />
    <EvalConsole v-else @exit="go('chat')" />
  </div>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import ChatPage from './components/chat/ChatPage.vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import EvalConsole from './components/layout/EvalConsole.vue'
import WorkspacePage from './components/layout/WorkspacePage.vue'
import { useSidebar } from './composables/use-sidebar'
import type { ThreadMessage } from './types/thread'

let sequence = 0
const { view, active, filtered, query, go, create, select, remove, renameActive } = useSidebar({
  nextId: () => `c-${(sequence += 1)}`
})

active.value.messages.push(...inject<ThreadMessage[]>('demoSeed', []))
</script>