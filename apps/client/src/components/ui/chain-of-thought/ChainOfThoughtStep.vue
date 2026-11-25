<template>
  <div class="cot-step relative flex gap-2.5 pb-2 last:pb-0">
    <span class="cot-rail absolute top-[22px] bottom-0 left-[6px] w-px bg-line2" aria-hidden="true" />
    <span class="relative z-1 mt-[5px] shrink-0 text-ink4">
      <slot name="icon" />
    </span>

    <div class="min-w-0 flex-1">
      <slot name="header" />
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ state: 'run' | 'done' | 'failed' }>()
</script>

<style scoped>
.cot-step:last-child .cot-rail {
  display: none;
}
</style>