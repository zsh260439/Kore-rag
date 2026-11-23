<template>
  <div class="flex items-center gap-0.5">
    <button
      type="button"
      class="flex h-[30px] items-center gap-1.5 rounded-r1 px-2 text-[11.5px] font-medium transition-colors"
      :class="mode === 'rag' ? 'bg-soft text-accent' : 'text-ink3 hover:bg-hover hover:text-ink2'"
      :aria-pressed="mode === 'rag'"
      aria-label="执行模式：RAG"
    >
      <AppIcon name="i-trace" class="size-[15px]" />
      <span>RAG</span>
      <AppIcon name="i-chevd" class="size-[11px] opacity-60" />
    </button>
    <button
      type="button"
      :disabled="agenticLocked"
      class="flex h-[30px] cursor-default items-center gap-1.5 rounded-r1 px-2 text-[11.5px] font-medium text-ink4"
      aria-pressed="false"
      aria-label="执行模式：Agentic，冻结期暂不可用"
      title="Agentic 暂未开放"
    >
      <AppIcon name="i-spark" class="size-[15px]" />
      <span>Agentic</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { ExecutionMode } from '@kore/share-type'
import AppIcon from '../ui/AppIcon.vue'

defineProps<{ mode: ExecutionMode; agenticLocked: boolean }>()
</script>
