<template>
  <ModuleShell>
    <KbDetailPanel v-if="detailId" :kb-id="detailId" @back="back" />
    <KbListPanel v-else @open="onOpen" />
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
