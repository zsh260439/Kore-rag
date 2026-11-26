<template>
  <ModuleShell title="知识库">
    <Tabs :model-value="section" @update:model-value="onSectionChange">
      <TabsList>
        <TabsTrigger value="overview">概览</TabsTrigger>
        <TabsTrigger value="list">知识库</TabsTrigger>
      </TabsList>

      <TabsContent value="overview">
        <OverviewPanel />
      </TabsContent>

      <TabsContent value="list">
        <KbDetailPanel v-if="detailId" :kb-id="detailId" @back="back" />
        <KbListPanel v-else @open="onOpen" />
      </TabsContent>
    </Tabs>
  </ModuleShell>
</template>

<script setup lang="ts">
import ModuleShell from '@/components/console/ModuleShell.vue'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useModuleNav } from '@/modules/module-nav'
import KbDetailPanel from './KbDetailPanel.vue'
import KbListPanel from './KbListPanel.vue'
import OverviewPanel from './OverviewPanel.vue'

type KbSection = 'overview' | 'list'

const { section, detailId, go, open, back } = useModuleNav<KbSection>('overview')

function onOpen(id: string) {
  open('list', id)
}

function onSectionChange(value: string | number) {
  go(value as KbSection)
}
</script>
