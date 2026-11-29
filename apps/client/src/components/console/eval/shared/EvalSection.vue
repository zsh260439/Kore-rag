<template>
  <section class="rounded-r4 border border-line bg-panel px-[14px] pb-[9px] pt-[13px]">
    <div class="mb-2 flex items-baseline justify-between gap-3">
      <h2 class="text-[13.5px] font-semibold text-ink">{{ title }}</h2>
      <slot name="hint">
        <span v-if="hint" class="eval-mono text-[10px] leading-none text-ink4">{{ hint }}</span>
      </slot>
    </div>
    <slot />
  </section>
</template>

<script setup lang="ts">
defineProps<{ title: string; hint?: string }>()
</script>
