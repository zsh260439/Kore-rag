<template>
  <div class="flex flex-col">
    <div class="mb-[22px] grid grid-cols-4 overflow-hidden rounded-r4 border border-line bg-panel">
      <div v-for="(item, index) in stats" :key="item.label" class="min-w-0 px-4 pb-[15px] pt-[14px]" :class="index === 0 ? '' : 'border-l border-line'">
        <div class="text-[10.5px] tracking-[0.02em] text-ink4">{{ item.label }}</div>
        <div class="mt-[3px] flex items-baseline gap-[3px]">
          <b class="eval-mono text-[22px] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">{{ item.value }}</b>
          <span class="eval-mono text-[10.5px] text-ink4">{{ item.unit }}</span>
        </div>
        <svg v-if="item.spark" class="mt-[9px] h-6 w-full opacity-90" viewBox="0 0 84 26" preserveAspectRatio="none" aria-hidden="true">
          <path :d="item.spark" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round" stroke-linecap="round" />
        </svg>
      </div>
    </div>

    <section class="mt-0 border-t-0 pt-0">
      <div class="mb-2 flex items-baseline justify-between gap-3">
        <h2 class="text-[13.5px] font-semibold text-ink">每日支出</h2>
        <span class="eval-mono text-[10px] text-ink4">{{ rangeLabel }} · 灰为未完整日</span>
      </div>
      <div class="relative flex h-[148px] items-end gap-[14px] pb-0.5 pt-2">
        <div v-for="(day, index) in days" :key="day.date" class="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
          <span class="eval-mono text-[12px] text-ink2">{{ day.costCny }}</span>
          <div
            class="w-full max-w-[54px] rounded-t-[2px] bg-accent opacity-[.82]"
            :style="{ height: `calc((100% - 42px) * ${(day.costCny / dayMax).toFixed(4)})`, background: day.complete ? undefined : '#a9b5b2' }"
          />
          <span class="h-[15px] text-center text-[11.5px] leading-[15px] text-ink4">{{ index % 2 === 0 ? shortDate(day.date) : '' }}</span>
        </div>
        <div class="pointer-events-none absolute inset-x-0 bottom-6 h-px bg-line" />
      </div>
    </section>

    <section class="mt-6 border-t border-line pt-4">
      <div class="mb-2 flex items-baseline justify-between gap-3">
        <h2 class="text-[13.5px] font-semibold text-ink">按 run 归集</h2>
        <span class="eval-mono text-[10px] text-ink4">最近 {{ runs.length }} 次</span>
      </div>
      <div :class="TABLE_WRAP">
        <table :class="TABLE">
          <thead>
            <tr :class="THEAD_ROW">
              <th :class="TH">Run</th>
              <th :class="TH">配置</th>
              <th :class="TH_RIGHT">题目</th>
              <th :class="TH_RIGHT">生成</th>
              <th :class="TH_RIGHT">Judge</th>
              <th :class="TH_RIGHT">检索</th>
              <th :class="TH_RIGHT">合计</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in runs" :key="row.taskId" class="transition-colors hover:bg-sunk">
              <td :class="`${TD} eval-mono text-[13px]`">{{ row.taskId }}</td>
              <td :class="`${TD} eval-mono text-[12.5px]`">{{ row.configLabel }} · {{ row.indexLabel }}</td>
              <td :class="TD_RIGHT">{{ row.caseCount }}</td>
              <td :class="TD_RIGHT">¥{{ row.generationCny.toFixed(2) }}</td>
              <td :class="TD_RIGHT">¥{{ row.judgeCny.toFixed(2) }}</td>
              <td :class="TD_RIGHT">¥{{ row.retrievalCny.toFixed(2) }}</td>
              <td :class="TD_RIGHT">¥{{ row.totalCny.toFixed(2) }}</td>
            </tr>
            <tr v-if="runs.length === 0">
              <td colspan="7" class="px-[11px]">
                <EvalEmpty :title="meta.emptyTitle" :description="meta.emptyDescription" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { EvalCostSummary } from '@kore/share-type'
import EvalEmpty from './shared/EvalEmpty.vue'
import { TABLE, TABLE_WRAP, TD, TD_RIGHT, TH, TH_RIGHT, THEAD_ROW } from './shared/eval-table'
import type { EvalPageMeta } from './eval-pages'

const props = defineProps<{ meta: EvalPageMeta; cost: EvalCostSummary | null }>()

const days = computed(() => props.cost?.days ?? [])
const runs = computed(() => props.cost?.runs ?? [])
const dayMax = computed(() => Math.max(1, ...days.value.map((day) => day.costCny)))
const rangeLabel = computed(() => {
  const rows = days.value
  return rows.length === 0 ? '—' : `${shortDate(rows[0].date)} → ${shortDate(rows.at(-1)!.date)}`
})

const stats = computed(() => {
  const row = props.cost
  const spark = days.value.map((day) => day.costCny)
  return [
    { label: '本月支出', value: row === null ? '—' : row.monthCostCny.toFixed(1), unit: 'CNY', spark: sparkPath(spark) },
    { label: '评测 run', value: row?.runCount === null || row === null ? '—' : `${row.runCount}`, unit: '次', spark: '' },
    { label: '单题均价', value: row?.costPerQuestionCny === null || row === null ? '—' : row.costPerQuestionCny.toFixed(3), unit: 'CNY', spark: '' },
    { label: '较上月', value: row?.monthOverMonthCny === null || row === null ? '—' : `${row.monthOverMonthCny > 0 ? '+' : ''}${row.monthOverMonthCny.toFixed(2)}`, unit: 'CNY', spark: '' }
  ]
})

function sparkPath(values: number[]): string {
  if (values.length < 2) return ''
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  return values
    .map((value, index) => {
      const x = index * (84 / (values.length - 1))
      const y = 24 - ((value - min) / span) * 21
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
}

function shortDate(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function exportCsv() {
  const rows = [['date', 'costCny', 'complete'], ...days.value.map((day) => [day.date, String(day.costCny), String(day.complete)])]
  const blob = new Blob([rows.map((row) => row.join(',')).join('\n')], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'eval-cost.csv'
  anchor.click()
  URL.revokeObjectURL(url)
}

defineExpose({ exportCsv })
</script>
