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

    <!-- out-in：先淡出旧模块再挂载新模块；只动 opacity，不动 transform -->
    <Transition name="module-fade" mode="out-in">
      <div :key="view" class="module-layer">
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
        <SettingsConsole v-else-if="view === 'set'" @rebuild="goRebuildFromSettings" />
        <EvalConsole v-else ref="evalRef" @exit="go('chat')" @open-trace="openTraceFromCase" />
      </div>
    </Transition>

    <AppToast />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, provide, ref } from 'vue'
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
import type { KnowledgeOpenTarget } from './types/knowledge'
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
const documentTarget = ref<KnowledgeOpenTarget | null>(null)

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
  // 模块切换有 out-in 淡出，EvalConsole 要等过渡结束才挂载：等 ref 出现再定位原 case。
  const consoleRef = await waitForEvalConsole()
  consoleRef?.openCase(detail.id)
}

/** 设置页改了切块参数：重建按知识库粒度执行，跳到知识库并说明下一步。 */
function goRebuildFromSettings() {
  push('切块参数已保存，需重建才生效：在知识库选择目标库后点「重建索引」')
  go('kb')
}

/** out-in 过渡期间新模块尚未挂载；最多等 400ms，拿不到就放弃定位而不是卡住页面。 */
async function waitForEvalConsole(): Promise<InstanceType<typeof EvalConsole> | null> {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    if (evalRef.value !== null) return evalRef.value
    await new Promise((resolve) => setTimeout(resolve, 16))
  }
  return null
}

active.value.messages.push(...inject<ThreadMessage[]>('demoSeed', []))
</script>
