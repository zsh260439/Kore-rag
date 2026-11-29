<template>
  <ModuleShell>
    <div :key="detailId ?? 'list'" class="kb-swap">
      <KbDetailPanel v-if="detailId" :kb-id="detailId" @back="back" />
      <KbListPanel v-else @open="onOpen" />
    </div>
  </ModuleShell>
</template>

<script setup lang="ts">
import ModuleShell from '@/components/console/ModuleShell.vue'
import { useModuleNav } from '@/modules/module-nav'
import KbDetailPanel from './KbDetailPanel.vue'
import KbListPanel from './KbListPanel.vue'

type KbSection = 'list' | 'docs'

const { detailId, open, back } = useModuleNav<KbSection>('list')

function onOpen(id: string) {
  open('docs', id)
}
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
