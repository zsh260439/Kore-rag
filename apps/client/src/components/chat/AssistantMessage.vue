<template>
  <MessageRow :at="message.at" tone="assistant">
    <div class="mt-0.5 mb-2 flex items-center gap-[7px]">
      <span class="text-[13.5px] font-semibold tracking-[-0.012em] text-name">KoreAI</span>
      <span
        v-if="message.status === 'stopped'"
        class="rounded-[4px] bg-sunk px-1.5 text-[11px] leading-[18px] text-ink4"
      >
        已停止
      </span>
    </div>

    <ProcessPanel
      v-if="message.process"
      :kind="message.process.kind"
      :status="message.status"
      :has-answer-delta="message.process.hasAnswerDelta"
      :narrative="message.process.narrative"
    />

    <p v-if="message.status === 'stopped' && !message.text.trim()" class="text-[15.5px] text-ink4">
      已停止生成，本次没有产生回答。
    </p>
    <AnswerBody v-else-if="message.text" :text="message.text" />

    <MessageActions v-if="message.status !== 'run'" />
  </MessageRow>
</template>

<script setup lang="ts">
import type { ThreadMessage } from '../../types/thread'
import AnswerBody from './AnswerBody.vue'
import MessageActions from './MessageActions.vue'
import MessageRow from './MessageRow.vue'
import ProcessPanel from './ProcessPanel.vue'

defineProps<{ message: ThreadMessage }>()
</script>
