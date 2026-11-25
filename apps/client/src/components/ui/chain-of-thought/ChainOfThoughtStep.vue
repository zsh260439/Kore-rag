<template>
  <div class="cot-step relative flex gap-3 pb-3 last:pb-0">
    <span class="cot-rail absolute top-6 bottom-0 left-[11px] w-px bg-line2" aria-hidden="true" />
    <span
      class="relative z-1 mt-[3px] grid size-[23px] shrink-0 place-items-center rounded-full border border-line2 bg-panel"
      :class="state === 'run' ? 'text-accent' : 'text-ink4'"
    >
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