<template>
  <MessageRow :at="message.at" tone="assistant" :last="last">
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
      v-if="message.process || message.steps?.length"
      :kind="message.process?.kind ?? 'dots'"
      :status="message.status"
      :has-answer-delta="message.process?.hasAnswerDelta ?? false"
      :narrative="message.process?.narrative ?? ''"
      :steps="message.steps"
    />

    <p v-if="notice.halt" class="text-[15.5px] text-ink4">{{ notice.halt }}</p>
    <AnswerBody v-else-if="message.text" :text="message.text" :on-activate="activate" />

    <CitationList
      v-if="message.citations?.length"
      :citations="message.citations"
      :errors="message.citationErrors"
      :active-n="openN"
      :on-activate="activate"
    />

    <CitationPopover
      v-if="openCitation"
      :citation="openCitation"
      :anchor="anchorEl"
      @close="closePopover"
    />

    <ErrorBar v-if="notice.error" :error="notice.error" />

    <MessageActions v-if="message.status !== 'run'" @copy="onCopy" />
  </MessageRow>
</template>

<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import type { ThreadMessage } from '../../types/thread'
import { terminalNoticeOf } from '../../process/terminal-notice'
import { copyToClipboard, stripCitationMarkers } from '../../utils/copy-text'
import AnswerBody from './AnswerBody.vue'
import CitationList from './CitationList.vue'
import CitationPopover from './CitationPopover.vue'
import ErrorBar from './ErrorBar.vue'
import MessageActions from './MessageActions.vue'
import MessageRow from './MessageRow.vue'
import ProcessPanel from './ProcessPanel.vue'

const props = withDefaults(defineProps<{ message: ThreadMessage; last?: boolean }>(), { last: false })

const notice = computed(() => terminalNoticeOf(props.message.status, props.message.text, props.message.error))

const pushToast = inject<(text: string) => void>('toastPush', () => {})

const openN = ref<number | null>(null)
const anchorEl = ref<HTMLElement | null>(null)

function activate(n: number, el: HTMLElement): void {
  if (openN.value === n) {
    closePopover()
    return
  }
  openN.value = n
  anchorEl.value = el
}

function closePopover(): void {
  openN.value = null
  anchorEl.value = null
}

const openCitation = computed(
  () => props.message.citations?.find((citation) => citation.n === openN.value)
)

async function onCopy() {
  const ok = await copyToClipboard(stripCitationMarkers(props.message.text))
  pushToast(ok ? '已复制回答' : '复制失败')
}
</script>