<template>
  <header class="flex items-start gap-4 px-8 pt-5 pb-3">
    <h1 class="min-w-0 truncate text-[23px] leading-[1.3] font-[650] tracking-[-0.01em] text-ink">
      {{ title }}
    </h1>
    <div class="ml-auto flex items-center gap-1">
      <button
        type="button"
        class="grid size-[30px] place-items-center rounded-r2 text-ink4 transition-colors hover:bg-sunk hover:text-ink2"
        aria-label="命令面板"
      >
        <AppIcon name="i-search" />
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import AppIcon from '../ui/AppIcon.vue'

defineProps<{ title: string }>()
</script>
