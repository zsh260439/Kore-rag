<template>
  <div class="grid place-items-center gap-1.5 px-4 py-12 text-center" data-eval-empty>
    <b class="text-[13px] font-semibold text-ink">{{ title }}</b>
    <span class="text-[12.5px] text-ink4">{{ description }}</span>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; description: string }>()
</script>
