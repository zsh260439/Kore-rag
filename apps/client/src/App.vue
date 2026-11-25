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
    <WorkspacePage v-else-if="view === 'kb'" view="kb" />
    <WorkspacePage v-else-if="view === 'trace'" view="trace" />
    <WorkspacePage v-else-if="view === 'set'" view="set" />
    <EvalConsole v-else @exit="go('chat')" />

    <AppToast :toasts="toasts" />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, provide } from 'vue'
import ChatPage from './components/chat/ChatPage.vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import EvalConsole from './components/layout/EvalConsole.vue'
import WorkspacePage from './components/layout/WorkspacePage.vue'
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

const { toasts, push } = useToast()
provide('toastPush', push)

active.value.messages.push(...inject<ThreadMessage[]>('demoSeed', []))
</script>