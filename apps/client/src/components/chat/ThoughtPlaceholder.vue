<script setup lang="ts">
const DELAY = ['', '[animation-delay:200ms]', '[animation-delay:400ms]']
</script>

<template>
  <span class="mb-2 inline-flex items-center gap-[3px]" role="status" aria-label="正在生成回答">
    <span
      v-for="(delay, index) in DELAY"
      :key="index"
      class="size-[3px] rounded-full bg-ink4 animate-[dotp_1.5s_ease-in-out_infinite]"
      :class="delay"
    />
  </span>
</template>
