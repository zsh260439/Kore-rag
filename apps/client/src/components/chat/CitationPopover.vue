<template>
  <Teleport to="body">
    <div
      v-if="position"
      ref="popEl"
      class="fixed z-[75] w-[340px] rounded-r3 border border-line2 bg-panel px-3 py-[11px] shadow-sh3"
      :style="{ left: `${position.left}px`, top: `${position.top}px` }"
      role="dialog"
      aria-label="引用详情"
    >
      <div class="mb-1.5 flex items-center gap-[7px] text-[11.5px] text-ink4">
        <b class="min-w-0 truncate font-medium text-ink2">{{ title }}</b>
        <span>{{ pageLabel }}</span>
        <span class="ml-auto shrink-0 tabular-nums">{{ scoreLabel }}</span>
      </div>

      <div
        class="overflow-hidden text-[12.5px] leading-[1.65] text-ink2"
        :class="expanded ? 'max-h-none' : 'max-h-[120px]'"
      >
        {{ citation.text ?? '—' }}
      </div>

      <div class="mt-2 flex items-center justify-between gap-3 border-t border-line pt-2 text-[11.5px] text-ink4">
        <span class="min-w-0 truncate">{{ meta || '—' }}</span>
        <button
          v-if="citation.text"
          type="button"
          class="flex h-[22px] shrink-0 items-center gap-1 rounded-[4px] px-[5px] text-accent transition-colors hover:bg-soft"
          @click="expanded = !expanded"
        >{{ expanded ? '收起' : '查看原文' }}</button>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { MessageCitation } from '../../types/thread'
import { citationMeta, citationTitle } from '../../utils/citations'
import { computePopPosition } from '../../utils/citation-popover'

const props = defineProps<{ citation: MessageCitation; anchor: HTMLElement | null }>()
const emit = defineEmits<{ close: [] }>()

const popEl = ref<HTMLElement | null>(null)
const expanded = ref(false)
const position = ref<{ left: number; top: number } | null>(null)

const title = computed(() => citationTitle(props.citation))
const meta = computed(() => citationMeta(props.citation))
const pageLabel = computed(() =>
  props.citation.page === null ? '—' : `第 ${props.citation.page} 页`
)
const scoreLabel = computed(() =>
  props.citation.score === null ? 'score —' : `score ${props.citation.score.toFixed(2)}`
)

function reposition(): void {
  if (!props.anchor) return
  const rect = props.anchor.getBoundingClientRect()
  const next = computePopPosition(
    { left: rect.left, top: rect.top, bottom: rect.bottom },
    { width: window.innerWidth, height: window.innerHeight },
    popEl.value?.offsetHeight
  )
  position.value = { left: next.left, top: next.top }
}

function onDocumentDown(event: MouseEvent): void {
  const target = event.target as Node
  if (popEl.value?.contains(target)) return
  if (props.anchor?.contains(target)) return
  emit('close')
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  document.addEventListener('mousedown', onDocumentDown)
  document.addEventListener('keydown', onKeydown)
  void nextTick(reposition)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentDown)
  document.removeEventListener('keydown', onKeydown)
})

watch(
  () => props.citation.n,
  () => {
    expanded.value = false
    void nextTick(reposition)
  }
)
</script>
