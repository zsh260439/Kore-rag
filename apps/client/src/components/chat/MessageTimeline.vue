<template>
  <div
    class="flex-1 overflow-y-auto pt-1.5 pb-1 [mask-image:linear-gradient(180deg,#000_0,#000_calc(100%-26px),rgba(0,0,0,0.06)_100%)]"
  >
    <template v-for="message in messages" :key="message.id">
      <UserMessage v-if="message.role === 'user'" :message="message" />
      <AssistantMessage v-else :message="message" />
    </template>
  </div>
</template>

<script setup lang="ts">
import type { ThreadMessage } from '../../types/thread'
import AssistantMessage from './AssistantMessage.vue'
import UserMessage from './UserMessage.vue'

defineProps<{ messages: ThreadMessage[] }>()
</script>
