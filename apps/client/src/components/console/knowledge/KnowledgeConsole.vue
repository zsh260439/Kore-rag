<template>
  <ModuleShell>
    <div :key="detailId ?? 'list'" class="kb-swap">
      <KbDetailPanel
        v-if="detailId"
        :kb-id="detailId"
        :initial-document-id="targetDocumentId"
        :focus="targetFocus"
        @back="onBack"
      />
      <KbListPanel v-else @open="onOpen" />
    </div>
  </ModuleShell>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import ModuleShell from '@/components/console/ModuleShell.vue'
import { useModuleNav } from '@/modules/module-nav'
import KbDetailPanel from './KbDetailPanel.vue'
import KbListPanel from './KbListPanel.vue'

type KbSection = 'list' | 'docs'

const props = defineProps<{
  openTarget?: {
    kbId: string
    documentId: string
    chunkId?: string
    page?: number | null
    section?: string | null
  } | null
}>()
const emit = defineEmits<{ openConsumed: [] }>()
const { detailId, open, back } = useModuleNav<KbSection>('list')
const targetDocumentId = ref<string | null>(null)
const targetFocus = ref<{ chunkId: string; page: number | null; section: string | null } | null>(null)

function onOpen(id: string) {
  targetDocumentId.value = null
  targetFocus.value = null
  open('docs', id)
}

function onBack() {
  targetDocumentId.value = null
  targetFocus.value = null
  back()
}

watch(
  () => props.openTarget,
  (target) => {
    if (!target) return
    targetDocumentId.value = target.documentId
    targetFocus.value = target.chunkId
      ? { chunkId: target.chunkId, page: target.page ?? null, section: target.section ?? null }
      : null
    open('docs', target.kbId)
    emit('openConsumed')
  },
  { immediate: true }
)
</script>

<style scoped>
.kb-swap {
  display: flex;
  flex: 1;
  min-height: 0;
  /* 只动透明度：任何 transform（含 identity）都会成为 fixed 弹层的包含块，把详情弹窗裁进本容器。 */
  animation: kb-page-in 0.22s cubic-bezier(0.2, 0.7, 0.3, 1);
}

@keyframes kb-page-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .kb-swap {
    animation: none;
  }
}
</style>
