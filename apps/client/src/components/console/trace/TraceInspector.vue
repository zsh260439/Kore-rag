<!--
  负责：链路追踪右侧 Inspector（时序、耗时构成、参数/输入/输出/错误、载荷、上一个/下一个）。
  不负责：span 选择与详情轮询；选中项由父层传入。
  被谁调用：TraceConsole。
-->
<template>
  <aside class="insp min-h-0 min-w-0 overflow-auto border-l border-line bg-panel">
    <div class="insp-h sticky top-0 z-[2] border-b border-line bg-subhead px-4 py-[14px]">
      <div class="t flex items-center gap-[7px] text-[12.5px] font-semibold text-ink">
        {{ selectedSlot.name }}
        <span class="ichip inline-flex h-[18px] items-center gap-1 rounded-[3px] px-[5px] text-[10px]" :class="chipOf(selectedSlot.insp.status).cls">
          {{ chipOf(selectedSlot.insp.status).label }}
        </span>
      </div>
      <div class="s mt-[4px] flex items-center gap-1.5 truncate font-mono text-[10.5px] text-ink4">{{ selectedSlot.insp.spanId }}</div>
    </div>

    <div class="i-sec border-b border-line px-[14px] py-3">
      <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">时序</h4>
      <div v-for="row in selectedSlot.insp.rows" :key="row.k" class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
        <span class="k text-[11px] text-ink4">{{ row.k }}</span>
        <span class="v break-words tabular-nums text-ink" :class="row.mono ? 'font-mono text-[10.5px] text-ink2' : ''">{{ row.v }}</span>
      </div>
    </div>

    <div v-if="costSegments.length" class="i-sec border-b border-line px-[14px] py-3">
      <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">耗时构成</h4>
      <div class="costbar mb-2 mt-[3px] flex h-[6px] gap-[1.5px] overflow-hidden rounded-[2px]">
        <i
          v-for="(seg, index) in costSegments"
          :key="index"
          class="h-full flex-none rounded-[2px]"
          :class="seg.bad ? 'bg-err' : 'bg-accent'"
          :style="{ flex: seg.ms, opacity: seg.bad ? 0.5 : shareOpacity[index % shareOpacity.length] }"
        />
      </div>
      <div class="costleg flex flex-wrap gap-[4px_11px] text-[10px] tabular-nums text-ink4">
        <span v-for="(seg, index) in costSegments" :key="index" class="flex items-center gap-1 whitespace-nowrap">
          <u class="block size-[6px] rounded-[1.5px] bg-accent" />
          {{ seg.label }} {{ seg.pct }}%
        </span>
      </div>
    </div>

    <div v-if="selectedSlot.insp.params.length" class="i-sec border-b border-line px-[14px] py-3">
      <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">
        参数<span v-if="selectedSlot.insp.params.length > 6" class="io-n font-normal normal-case text-ink4">{{ selectedSlot.insp.params.length }} 项 · 滚动</span>
      </h4>
      <div class="io max-h-[176px] overflow-auto overscroll-contain">
        <div v-for="row in selectedSlot.insp.params" :key="row.k" class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
          <span class="k text-[11px] text-ink4">{{ row.k }}</span>
          <span class="v mono break-words font-mono text-[10.5px] text-ink2">{{ row.v }}</span>
        </div>
      </div>
    </div>

    <div v-if="selectedSlot.insp.input.length" class="i-sec border-b border-line px-[14px] py-3">
      <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">
        输入<span v-if="selectedSlot.insp.input.length > 6" class="io-n font-normal normal-case text-ink4">{{ selectedSlot.insp.input.length }} 项 · 滚动</span>
      </h4>
      <div class="io max-h-[176px] overflow-auto overscroll-contain">
        <div v-for="row in selectedSlot.insp.input" :key="row.k" class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
          <span class="k text-[11px] text-ink4">{{ row.k }}</span>
          <span class="v mono break-words font-mono text-[10.5px] text-ink2">{{ row.v }}</span>
        </div>
      </div>
    </div>

    <div v-if="selectedSlot.insp.output.length" class="i-sec border-b border-line px-[14px] py-3">
      <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">
        输出<span v-if="selectedSlot.insp.output.length > 6" class="io-n font-normal normal-case text-ink4">{{ selectedSlot.insp.output.length }} 项 · 滚动</span>
      </h4>
      <div class="io max-h-[176px] overflow-auto overscroll-contain">
        <div v-for="row in selectedSlot.insp.output" :key="row.k" class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
          <span class="k text-[11px] text-ink4">{{ row.k }}</span>
          <span class="v mono break-words font-mono text-[10.5px] text-ink2">{{ row.v }}</span>
        </div>
      </div>
    </div>

    <div v-if="selectedSlot.insp.error" class="i-sec border-b border-line px-[14px] py-3">
      <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">错误</h4>
      <div class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
        <span class="k text-[11px] text-ink4">code</span>
        <span class="v mono break-words font-mono text-[10.5px] text-ink2">{{ selectedSlot.insp.error.code }}</span>
      </div>
      <div class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
        <span class="k text-[11px] text-ink4">message</span>
        <span class="v break-words text-ink">{{ selectedSlot.insp.error.message }}</span>
      </div>
    </div>

    <div v-else-if="detail.error" class="i-sec border-b border-line px-[14px] py-3">
      <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">
        运行级错误<span class="io-n font-normal normal-case text-ink4">未落到具体 span</span>
      </h4>
      <div class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
        <span class="k text-[11px] text-ink4">code</span>
        <span class="v mono break-words font-mono text-[10.5px] text-ink2">{{ detail.error.code }}</span>
      </div>
      <div class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
        <span class="k text-[11px] text-ink4">message</span>
        <span class="v break-words text-ink">{{ detail.error.message }}</span>
      </div>
      <div v-if="detail.error.stage" class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
        <span class="k text-[11px] text-ink4">stage</span>
        <span class="v break-words text-ink">{{ detail.error.stage }}</span>
      </div>
    </div>

    <div class="i-sec border-b border-line px-[14px] py-3 last:border-b-0 last:pb-[26px]">
      <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">
        载荷<span class="io-n font-normal normal-case text-ink4">span payload</span>
      </h4>
      <pre class="max-h-[260px] overflow-auto whitespace-pre-wrap break-words rounded-r6 border border-line bg-codebg p-[9px_10px] text-[10.5px] leading-[1.65] text-ink3">
        <span v-for="(token, index) in payloadTokens" :key="index" :class="tokenClass(token.kind)">{{ token.text }}</span>
      </pre>
    </div>

    <div class="insp-foot sticky bottom-0 z-[3] flex items-center gap-2 border-t border-line bg-subhead px-[14px] py-2">
      <Button variant="outline" size="sm" :disabled="selectedIndex <= 0" @click="emit('nav', -1)">
        <AppIcon name="i-chev" class="size-3 rotate-180" />
        上一个
      </Button>
      <span class="pos m-auto text-[11px] tabular-nums text-ink4">{{ selectedIndex + 1 }} / {{ detail.inspSlots.length }}</span>
      <Button variant="outline" size="sm" :disabled="selectedIndex >= detail.inspSlots.length - 1" @click="emit('nav', 1)">
        下一个
        <AppIcon name="i-chev" class="size-3" />
      </Button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue'
import { Button } from '@/components/ui/button'
import { traceChipOf as chipOf, tokenClass } from './trace-render'
import type { TraceDetailModel } from './trace-view'
import type { JsonTokenKind } from './trace-inspector'

type InspSlot = TraceDetailModel['inspSlots'][number]

defineProps<{
  detail: TraceDetailModel
  selectedSlot: InspSlot
  selectedIndex: number
  costSegments: Array<{ ms: number; pct: number; label: string; bad: boolean }>
  payloadTokens: Array<{ kind: JsonTokenKind; text: string }>
  shareOpacity: number[]
}>()

const emit = defineEmits<{ nav: [delta: number] }>()
</script>
