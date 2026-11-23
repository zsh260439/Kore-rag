<template>
  <section
    v-if="rows.length"
    class="mt-3.5 overflow-hidden rounded-r2 border border-line2 bg-panel shadow-sh1"
    aria-label="引用来源"
  >
    <header class="flex items-center gap-2 px-3.5 pb-2 pt-2.5">
      <AppIcon name="i-doc" class="size-[13px] text-accent" />
      <b class="text-[12px] font-semibold text-ink2">引用来源</b>
      <span class="text-[10.5px] tabular-nums text-ink4">{{ rows.length }} 处</span>
    </header>

    <ol>
      <li v-for="citation in rows" :key="citation.n" class="border-t border-line">
        <button
          type="button"
          class="flex w-full gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-hover"
          :class="activeN === citation.n ? 'bg-soft' : ''"
          :aria-pressed="activeN === citation.n"
          @click="onActivate?.(citation.n, $event.currentTarget as HTMLElement)"
        >
          <span
            class="flex size-5 shrink-0 items-center justify-center rounded-[6px] bg-soft font-mono text-[11px] font-semibold text-accent"
          >{{ citation.n }}</span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-[12.5px] font-medium text-ink2">{{ citationTitle(citation) }}</p>
            <p v-if="citationMeta(citation)" class="mt-0.5 truncate font-mono text-[10.5px] text-ink4">
              {{ citationMeta(citation) }}
            </p>
            <p v-if="citation.text" class="mt-1 line-clamp-2 text-[11.5px] leading-[1.62] text-ink3">
              {{ citation.text }}
            </p>
          </div>
        </button>
      </li>
    </ol>

    <p v-if="errors?.length" class="px-3.5 pb-2.5 text-[11px] text-warn">
      {{ errors.length }} 处引用未匹配到证据：{{ errors.join('、') }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { MessageCitation } from '../../types/thread'
import { citationMeta, citationTitle, orderedCitations } from '../../utils/citations'
import AppIcon from '../ui/AppIcon.vue'

const props = defineProps<{
  citations: MessageCitation[]
  errors?: string[]
  activeN?: number | null
  onActivate?: (n: number, el: HTMLElement) => void
}>()

const rows = computed(() => orderedCitations(props.citations))
</script>
