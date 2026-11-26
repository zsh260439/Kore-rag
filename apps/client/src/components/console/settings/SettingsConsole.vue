<template>
  <ModuleShell title="设置">
    <Empty>
      <EmptyHeader>
        <EmptyTitle>暂无可配置项</EmptyTitle>
        <EmptyDescription>接入真实配置后，可在此管理模型与检索参数。</EmptyDescription>
      </EmptyHeader>
    </Empty>
  </ModuleShell>
</template>

<script setup lang="ts">
import ModuleShell from '../ModuleShell.vue'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
</script>
