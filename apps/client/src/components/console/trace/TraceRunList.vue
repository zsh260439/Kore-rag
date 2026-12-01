<!--
  负责：链路追踪左侧运行列表（搜索、筛选、虚拟滚动、行选择）。
  不负责：数据加载、详情轮询、路由状态。
  被谁调用：TraceConsole。
-->
<template>
  <aside class="runs flex min-h-0 flex-col border-r border-line bg-side" aria-label="运行列表">
    <div class="rh flex h-[42px] items-center gap-2 border-b border-line px-3">
      <label class="ssearch flex h-7 flex-1 items-center gap-1.5 rounded-r2 border border-line bg-panel px-2 focus-within:border-line2">
        <AppIcon name="i-search" class="size-3.5 shrink-0 text-ink4" />
        <input
          v-model="query"
          type="text"
          class="h-full min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink4"
          placeholder="搜索问题 / ID / status:ok"
          aria-label="搜索运行：问题、ID、模型或字段限定（status / mode / model / id / conv）"
          @keydown.enter.prevent="emit('openFirstMatch')"
          @keydown.esc="query = ''"
        />
      </label>
    </div>

    <div class="rfilt flex flex-wrap gap-[3px] border-b border-line px-2.5 py-2">
      <button
        v-for="option in filters"
        :key="option.key"
        type="button"
        class="rf flex h-6 items-center rounded-full px-2 text-[11.5px] text-ink4 transition-colors hover:bg-sunk hover:text-ink"
        :class="filter === option.key ? 'bg-panel font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)]' : ''"
        @click="filter = option.key"
      >
        {{ option.label }}
        <span class="c ml-1 font-mono text-[10px] text-ink4">{{ counts[option.key] }}</span>
      </button>
    </div>

    <div v-if="searchHint" class="search-hint flex items-center gap-2 border-b border-line px-2.5 py-1.5 text-[10.5px] text-ink4">
      <span class="min-w-0 truncate">{{ searchHint }}</span>
      <span class="ml-auto flex-none tabular-nums">{{ visibleRows.length }} / {{ rows.length }}</span>
    </div>
    <div v-if="droppedRuns > 0" class="flex items-center gap-1.5 border-b border-line px-2.5 py-1.5 text-[10.5px] text-warn">
      <AppIcon name="i-alert" class="size-3 flex-none" />
      <span>{{ droppedRuns }} 条运行字段不合法，已隐藏</span>
    </div>

    <div
      v-bind="containerProps"
      class="runlist min-h-0 flex-1 overflow-auto overscroll-contain p-1.5"
      role="list"
      aria-label="运行列表"
      @keydown="emit('runKeydown', $event)"
    >
      <div v-if="listLoading" class="runlist-empty px-2 py-[26px] text-center text-[11.5px] text-ink4">加载中…</div>
      <div v-else-if="visibleRows.length === 0" class="runlist-empty px-2 py-[26px] text-center text-[11.5px] text-ink4">
        没有匹配的运行
      </div>
      <div v-else v-bind="wrapperProps">
        <button
          v-for="entry in virtualRows"
          :key="entry.data.runId"
          type="button"
          class="run relative block w-full overflow-hidden rounded-r2 px-2.5 py-[9px] text-left transition-colors hover:bg-sunk"
          :class="detailId === entry.data.runId ? 'bg-panel shadow-[inset_0_0_0_1px_var(--color-line)]' : ''"
          :style="{ height: `${runRowHeight}px` }"
          :data-run-id="entry.data.runId"
          role="listitem"
          :aria-current="detailId === entry.data.runId ? 'true' : undefined"
          :title="entry.data.title"
          @click="emit('openRow', entry.data)"
          @keydown.enter.prevent="emit('openRow', entry.data)"
          @keydown.space.prevent="emit('openRow', entry.data)"
        >
          <div class="l1 flex items-center gap-1.5 text-[12.5px] font-semibold leading-[18px] text-ink">
            <i class="sdot size-[5px] flex-none rounded-full" :class="dotClass(entry.data.status)" />
            <span class="ttl min-w-0 flex-1 truncate">{{ entry.data.title }}</span>
            <span class="ml-auto flex-none font-mono text-[10px] font-normal tabular-nums text-ink4">{{ entry.data.timeLabel }}</span>
          </div>
          <div class="l2 mt-[3px] flex items-center gap-1.5 overflow-hidden whitespace-nowrap pl-3 font-mono text-[10.5px] leading-[14px] text-ink4">
            <span class="id min-w-0 truncate">{{ entry.data.runId }}</span>
            <span v-if="entry.data.status === 'err'" class="flex-none text-err">失败</span>
          </div>
          <div class="l3 mt-[3px] flex items-center gap-1.5 overflow-hidden whitespace-nowrap pl-3 font-mono text-[10px] leading-[14px] text-ink4">
            <span class="flex-none">{{ entry.data.modeLabel }}{{ entry.data.think ? ' · 深度思考' : '' }}</span>
            <span class="min-w-0 truncate">{{ entry.data.model }}</span>
            <span v-if="entry.data.status === 'run'" class="live-pill ml-auto flex flex-none items-center gap-1 text-accent">
              <i class="size-[4px] rounded-full bg-accent animate-[dotp_1.4s_infinite]" />
              检索中
            </span>
          </div>
        </button>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue'
import { traceDotClass as dotClass } from './trace-render'
import type { TraceFilterKey, TraceRow } from './trace-view'

defineProps<{
  query: string
  filter: TraceFilterKey
  counts: Record<string, number>
  filters: ReadonlyArray<{ key: TraceFilterKey; label: string }>
  searchHint: string
  visibleRows: TraceRow[]
  rows: TraceRow[]
  droppedRuns: number
  listLoading: boolean
  virtualRows: Array<{ data: TraceRow }>
  containerProps: Record<string, unknown>
  wrapperProps: Record<string, unknown>
  detailId: string | null
  runRowHeight: number
}>()

const query = defineModel<string>('query', { required: true })
const filter = defineModel<TraceFilterKey>('filter', { required: true })

const emit = defineEmits<{
  openFirstMatch: []
  openRow: [row: TraceRow]
  runKeydown: [event: KeyboardEvent]
}>()
</script>
