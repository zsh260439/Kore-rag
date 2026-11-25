<template>
  <Popover :open="true" :modal="false" @update:open="onOpenChange">
    <PopoverContent
      :reference="anchor ?? undefined"
      side="bottom"
      align="start"
      :side-offset="6"
      :collision-padding="12"
      content-class="w-[340px] px-3 py-[11px]"
      aria-label="引用详情"
      @pointer-down-outside="emit('close')"
      @escape-key-down="emit('close')"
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
    </PopoverContent>
  </Popover>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { MessageCitation } from '../../types/thread'
import { citationMeta, citationTitle } from '../../utils/citations'
import Popover from '../ui/popover/Popover.vue'
import PopoverContent from '../ui/popover/PopoverContent.vue'

const props = defineProps<{ citation: MessageCitation; anchor: HTMLElement | null }>()
const emit = defineEmits<{ close: [] }>()

const expanded = ref(false)

const title = computed(() => citationTitle(props.citation))
const meta = computed(() => citationMeta(props.citation))
const pageLabel = computed(() =>
  props.citation.page === null ? '—' : `第 ${props.citation.page} 页`
)
const scoreLabel = computed(() =>
  props.citation.score === null ? 'score —' : `score ${props.citation.score.toFixed(2)}`
)

/** 受控 open 恒为 true；父级 v-if 负责卸载，关闭时只向外抛事件。 */
function onOpenChange(open: boolean): void {
  if (!open) emit('close')
}

watch(
  () => props.citation.n,
  () => {
    expanded.value = false
  }
)
</script>