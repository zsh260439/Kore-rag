<template>
  <MessageRow :at="message.at" tone="user">
    <div
      class="mt-1 max-w-[640px] rounded-r4 border border-line bg-sunk px-3.5 py-[11px] text-[14.5px] leading-[1.7] text-ink2 break-words whitespace-pre-wrap"
    >
      {{ message.text }}
    </div>
  </MessageRow>
</template>

<script setup lang="ts">
import type { ThreadMessage } from '../../types/thread'
import MessageRow from './MessageRow.vue'

defineProps<{ message: ThreadMessage }>()
</script>
