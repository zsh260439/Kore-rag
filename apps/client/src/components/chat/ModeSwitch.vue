<template>
  <div class="flex items-center rounded-full border border-line bg-sunk p-[2px]" role="group" aria-label="执行模式">
    <button
      type="button"
      class="flex h-[24px] items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors"
      :class="mode === 'rag' ? 'bg-panel text-accent shadow-sm' : 'text-ink3'"
      :aria-pressed="mode === 'rag'"
      aria-label="执行模式：RAG，当前已选"
    >
      <AppIcon name="i-trace" class="size-[12px]" />
      <span>RAG</span>
    </button>
    <button
      type="button"
      :disabled="agenticLocked"
      class="flex h-[24px] cursor-not-allowed items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-ink4 opacity-60"
      aria-pressed="false"
      aria-label="执行模式：Agentic，未开放"
      title="Agentic 尚未开放，当前仅支持 RAG"
    >
      <AppIcon name="i-spark" class="size-[12px]" />
      <span>Agentic</span>
      <AppIcon name="i-lock" class="size-[11px]" />
    </button>
  </div>
</template>

<script setup lang="ts">
import type { ExecutionMode } from '@kore/share-type'
import AppIcon from '../ui/AppIcon.vue'

/** 分段互斥：同一时刻仅一个模式高亮；Agentic 冻结期灰置加锁不可选（T-16）。 */
defineProps<{ mode: ExecutionMode; agenticLocked: boolean }>()
</script>