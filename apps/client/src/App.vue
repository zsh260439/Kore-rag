<template>
  <div class="grid h-full grid-rows-[minmax(0,1fr)] overflow-hidden bg-bg" :class="gridClass">
    <AppSidebar
      v-if="view !== 'eval'"
      v-model:query="query"
      :view="view"
      :entries="entries"
      :active-id="active.id"
      :collapsed="collapsed"
      @navigate="go"
      @toggle="toggleCollapsed"
      @new="create"
      @select="select"
      @remove="remove"
    />

    <ChatPage
      v-if="view === 'chat'"
      :key="active.id"
      :conversation="active"
      @rename="renameActive"
      @touch="touchActive"
    />
    <KnowledgeConsole v-else-if="view === 'kb'" />
    <TraceConsole v-else-if="view === 'trace'" />
    <SettingsConsole v-else-if="view === 'set'" />
    <EvalConsole v-else @exit="go('chat')" />

    <AppToast />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, provide } from 'vue'
import ChatPage from './components/chat/ChatPage.vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import EvalConsole from './components/console/eval/EvalConsole.vue'
import KnowledgeConsole from './components/console/knowledge/KnowledgeConsole.vue'
import SettingsConsole from './components/console/settings/SettingsConsole.vue'
import TraceConsole from './components/console/trace/TraceConsole.vue'
import AppToast from './components/ui/AppToast.vue'
import { useSidebar } from './composables/use-sidebar'
import { useToast } from './composables/use-toast'
import type { ThreadMessage } from './types/thread'

let sequence = 0
const { view, active, entries, query, collapsed, go, toggleCollapsed, create, select, remove, renameActive, touchActive } = useSidebar({
  nextId: () => `c-${(sequence += 1)}`,
  now: () => Date.now()
})

const gridClass = computed(() => {
  if (view.value === 'eval') return 'grid-cols-1'
  return collapsed.value ? 'grid-cols-[64px_minmax(0,1fr)]' : 'grid-cols-[236px_minmax(0,1fr)]'
})

const { push } = useToast()
provide('toastPush', push)

active.value.messages.push(...inject<ThreadMessage[]>('demoSeed', []))
</script>