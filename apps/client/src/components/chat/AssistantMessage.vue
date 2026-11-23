<script setup lang="ts">
import type { ThreadMessage } from '../../types/thread'
import AnswerBody from './AnswerBody.vue'
import MessageActions from './MessageActions.vue'

defineProps<{ message: ThreadMessage }>()
</script>

<template>
  <div class="group/msg relative">
    <div class="relative mx-auto w-full max-w-[824px] px-8 pt-0.5 pb-[22px]">
      <time class="absolute top-[11px] right-[calc(100%-16px)] font-mono text-[12px] font-medium tracking-[0.01em] text-ink4 tabular-nums">
        {{ message.at }}
      </time>

      <span class="absolute top-2.5 bottom-0 left-5 w-2" aria-hidden="true">
        <span class="absolute top-2.5 bottom-0 left-[3px] w-px bg-line" />
        <span class="absolute top-1.5 left-0 size-[7px] rounded-full bg-accent ring-4 ring-bg" />
      </span>

      <div class="w-full min-w-0">
        <div class="mt-0.5 mb-2 flex items-center gap-[7px]">
          <span class="text-[13.5px] font-semibold tracking-[-0.012em] text-[#3d4a50]">KoreAI</span>
          <span
            v-if="message.status === 'stopped'"
            class="rounded-[4px] bg-sunk px-1.5 text-[11px] leading-[18px] text-ink4"
          >
            已停止
          </span>
        </div>

        <p v-if="message.status === 'stopped' && !message.text.trim()" class="text-[15.5px] text-ink4">
          已停止生成，本次没有产生回答。
        </p>
        <AnswerBody v-else :text="message.text" />

        <MessageActions v-if="message.status !== 'streaming'" />
      </div>
    </div>
  </div>
</template>
