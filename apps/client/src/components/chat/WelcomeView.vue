<template>
  <div class="mx-auto w-full max-w-[824px] px-8">
    <h1 class="mb-[11px] text-[31px] leading-[1.32] font-[650] tracking-[-0.02em] text-ink">
      问你的知识库，<br />答案落到出处。
    </h1>
    <p class="mb-[22px] max-w-[46ch] text-[14.5px] leading-[1.8] text-ink3">{{ lede }}</p>

    <div class="mt-[26px] mb-1.5 grid grid-cols-4 border-b border-line">
      <div v-for="cell in cells" :key="cell.key" class="pb-[15px]">
        <span class="block text-[10.5px] text-ink4">{{ cell.key }}</span>
        <span v-if="loading" class="skeleton mt-[6px] h-[19px] w-[64px]"></span>
        <span v-else class="mt-[5px] block text-[19px] leading-[1.25] font-semibold text-ink tabular-nums">
          {{ cell.value === null ? '—' : cell.value.toLocaleString() }}<em class="ml-1 text-[11.5px] font-normal not-italic text-ink4">{{ cell.value === null ? '' : cell.unit }}</em>
        </span>
      </div>
    </div>

    <div>
      <template v-for="(item, index) in suggestions" :key="item.question">
        <div
          v-if="index === 0 || suggestions[index - 1].group !== item.group"
          class="mt-[15px] mb-1 flex items-center gap-[9px] border-b border-line px-0.5 pt-4 pb-[5px] text-[10px] leading-none font-medium text-ink4"
        >
          {{ item.group }}
        </div>
        <button
          type="button"
          class="grid w-full grid-cols-[24px_1fr_auto] items-center gap-[10px] border-b border-line px-0.5 py-[9px] text-left text-ink2 transition-[background,padding,color] hover:bg-[#f5f6f8] hover:pl-1.5 hover:text-accent"
          @click="emit('pick', item.question)"
        >
          <span class="text-[10.5px] font-medium text-ink4 tabular-nums">{{ String(index + 1).padStart(2, '0') }}</span>
          <span class="text-[14.5px]">{{ item.question }}</span>
          <span class="text-[10.5px] text-ink4">{{ item.hint }}</span>
        </button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { WelcomeSuggestion } from '../../dev/welcome-fixture'

const props = defineProps<{
  stats: { ready: number | null; chunks: number | null; kbCount: number | null; pending: number | null }
  loading?: boolean
  suggestions: WelcomeSuggestion[]
}>()

const emit = defineEmits<{ pick: [question: string] }>()

const cells = computed(() => [
  { key: '已就绪', value: props.stats.ready, unit: '个文档' },
  { key: '分块', value: props.stats.chunks, unit: '块' },
  { key: '知识库', value: props.stats.kbCount, unit: '个' },
  { key: '待处理', value: props.stats.pending, unit: '个' }
])

const lede = computed(() =>
  props.loading
    ? '正在读取知识库统计…'
    : props.stats.ready === null
      ? '知识库统计暂不可用，当前显示为 —。'
      : `${props.stats.ready} 个文档已就绪，覆盖 ${props.stats.kbCount} 个知识库。`
)
</script>
