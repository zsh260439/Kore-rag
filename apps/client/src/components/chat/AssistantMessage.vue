<template>
  <MessageRow :at="message.at" tone="assistant">
    <div class="mt-0.5 mb-2 flex items-center gap-[7px]">
      <span class="text-[13.5px] font-semibold tracking-[-0.012em] text-name">KoreAI</span>
      <span
        v-if="notice.tag"
        class="rounded-[3px] border px-[5px] py-[1.5px] text-[10.5px]"
        :class="notice.tag === '失败'
          ? 'border-[rgba(179,64,42,.35)] bg-[rgba(179,64,42,.08)] text-err'
          : 'border-[rgba(184,135,58,.35)] bg-[rgba(184,135,58,.10)] text-warn'"
      >
        {{ notice.tag }}
      </span>
    </div>

    <ProcessPanel
      v-if="message.process"
      :kind="message.process.kind"
      :status="message.status"
      :has-answer-delta="message.process.hasAnswerDelta"
      :narrative="message.process.narrative"
    />

    <p v-if="notice.halt" class="text-[15.5px] text-ink4">{{ notice.halt }}</p>
    <AnswerBody v-else-if="message.text" :text="message.text" />

    <ErrorBar v-if="notice.error" :error="notice.error" />

    <MessageActions v-if="message.status !== 'run'" @copy="onCopy" />
  </MessageRow>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue'
import type { ThreadMessage } from '../../types/thread'
import { terminalNoticeOf } from '../../process/terminal-notice'
import { copyToClipboard, stripCitationMarkers } from '../../utils/copy-text'
import AnswerBody from './AnswerBody.vue'
import ErrorBar from './ErrorBar.vue'
import MessageActions from './MessageActions.vue'
import MessageRow from './MessageRow.vue'
import ProcessPanel from './ProcessPanel.vue'

const props = defineProps<{ message: ThreadMessage }>()

const notice = computed(() => terminalNoticeOf(props.message.status, props.message.text, props.message.error))

const pushToast = inject<(text: string) => void>('toastPush', () => {})

async function onCopy() {
  const ok = await copyToClipboard(stripCitationMarkers(props.message.text))
  pushToast(ok ? '已复制回答' : '复制失败')
}
</script>