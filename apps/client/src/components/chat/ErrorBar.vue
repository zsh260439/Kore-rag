<template>
  <div
    class="mt-3.5 flex items-center gap-2 rounded-[6px] border border-[rgba(179,64,42,.2)] border-l-2 border-l-err bg-[rgba(179,64,42,.08)] px-3 py-[9px] text-[12px] text-err"
    role="alert"
  >
    <AppIcon name="i-alert" class="size-[14px]" />
    <b class="font-semibold font-mono">{{ error.code }}</b>
    <span>{{ error.message }}</span>
    <span v-if="error.stage" class="ml-auto whitespace-nowrap text-[11px] opacity-80">{{ error.stage }} · 可重试</span>
  </div>
</template>

<script setup lang="ts">
import type { PublicError } from '@kore/share-type'
import AppIcon from '../ui/AppIcon.vue'

defineProps<{ error: PublicError }>()
</script>