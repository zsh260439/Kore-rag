<template>
  <ModuleShell>
    <div :key="detailId ?? 'list'" class="kb-swap">
      <KbDetailPanel
        v-if="detailId"
        :kb-id="detailId"
        :initial-document-id="targetDocumentId"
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

const props = defineProps<{ openTarget?: { kbId: string; documentId: string } | null }>()
const emit = defineEmits<{ openConsumed: [] }>()
const { detailId, open, back } = useModuleNav<KbSection>('list')
const targetDocumentId = ref<string | null>(null)

function onOpen(id: string) {
  targetDocumentId.value = null
  open('docs', id)
}

function onBack() {
  targetDocumentId.value = null
  back()
}

watch(
  () => props.openTarget,
  (target) => {
    if (!target) return
    targetDocumentId.value = target.documentId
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
  animation: kb-page-in 0.22s cubic-bezier(0.2, 0.7, 0.3, 1) both;
}

@keyframes kb-page-in {
  from {
    opacity: 0;
    transform: translateY(7px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .kb-swap {
    animation: none;
  }
}
</style>
