<template>
  <div class="pointer-events-none fixed bottom-[22px] left-1/2 z-[90] flex -translate-x-1/2 flex-col items-center gap-2">
    <div
      v-for="item in toasts"
      :key="item.id"
      class="flex items-center gap-2 rounded-full bg-[#202a30] px-3.5 py-[9px] text-[12.5px] text-[#f3f3ef] shadow-composer"
      role="status"
    >
      {{ item.text }}
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ToastItem } from '../../composables/use-toast'

defineProps<{ toasts: ToastItem[] }>()
</script>