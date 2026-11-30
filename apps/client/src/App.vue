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
    <KnowledgeConsole
      v-else-if="view === 'kb'"
      :open-target="documentTarget"
      @open-consumed="documentTarget = null"
    />
    <TraceConsole
      v-else-if="view === 'trace'"
      :eval-context="evalContext"
      :can-open-document="true"
      @back-to-case="backToCase"
      @open-document="openDocumentFromTrace"
    />
    <SettingsConsole v-else-if="view === 'set'" />
    <EvalConsole v-else ref="evalRef" @exit="go('chat')" @open-trace="openTraceFromCase" />

    <AppToast />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, provide, ref } from 'vue'
import ChatPage from './components/chat/ChatPage.vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import EvalConsole from './components/console/eval/EvalConsole.vue'
import KnowledgeConsole from './components/console/knowledge/KnowledgeConsole.vue'
import SettingsConsole from './components/console/settings/SettingsConsole.vue'
import TraceConsole from './components/console/trace/TraceConsole.vue'
import AppToast from './components/ui/AppToast.vue'
import type { EvalCaseDetail } from '@kore/share-type'
import { useSidebar } from './composables/use-sidebar'
import { useToast } from './composables/use-toast'
import type { ThreadMessage } from './types/thread'
import { fetchDocumentLocation } from './api/knowledge'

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

/** 评测 Case → 链路追踪的上下文：只带真实 case 字段，runId 由链路页按 taskId 解析。 */
const evalContext = ref<EvalCaseDetail | null>(null)
const evalRef = ref<InstanceType<typeof EvalConsole> | null>(null)
/** 链路追踪命中项 → 知识库文档：kbId 由服务端按 documentId 反查，前端不猜。 */
const documentTarget = ref<{
  kbId: string
  documentId: string
  chunkId?: string
  page?: number | null
  section?: string | null
} | null>(null)

function openTraceFromCase(detail: EvalCaseDetail) {
  evalContext.value = detail
  go('trace')
}

async function openDocumentFromTrace(hit: {
  documentId: string
  chunkId: string
  page: number | null
  section: string | null
}) {
  const location = await fetchDocumentLocation(hit.documentId)
  if (!location.ok || location.kbId === null) {
    push('无法定位该文档所属的知识库')
    return
  }
  documentTarget.value = {
    kbId: location.kbId,
    documentId: hit.documentId,
    chunkId: hit.chunkId,
    page: hit.page,
    section: hit.section,
  }
  go('kb')
}

async function backToCase() {
  const detail = evalContext.value
  evalContext.value = null
  go('eval')
  if (detail === null) return
  // EvalConsole 在切回时才重新挂载，等一帧再定位到原 case。
  await nextTick()
  evalRef.value?.openCase(detail.id)
}

active.value.messages.push(...inject<ThreadMessage[]>('demoSeed', []))
</script>
