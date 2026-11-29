<template>
  <div class="grid grid-cols-[minmax(0,1.62fr)_minmax(0,0.9fr)] gap-[30px]">
    <section class="border-t-0 pt-0">
      <div :class="TABLE_WRAP">
        <table :class="TABLE">
          <thead>
            <tr :class="THEAD_ROW">
              <th :class="TH">版本</th>
              <th :class="TH">名称</th>
              <th :class="TH_RIGHT">题数</th>
              <th :class="TH">类型分布</th>
              <th :class="TH">更新时间</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in datasets" :key="row.id" class="transition-colors hover:bg-sunk" :class="row.current ? 'bg-soft' : ''">
              <td :class="`${TD} eval-mono text-[13px]`">
                {{ row.label }}
                <span v-if="row.current" class="ml-1.5 inline-flex h-5 items-center rounded-[3px] border border-[rgba(23,107,117,.28)] bg-soft px-[7px] text-[12px] text-accent">当前</span>
              </td>
              <td :class="TD">{{ row.name }}</td>
              <td :class="TD_RIGHT">{{ row.caseCount }}</td>
              <td :class="`${TD} text-[12.5px] text-ink4`">事实 {{ row.factCount }} · 多跳 {{ row.multiCount }} · 拒答 {{ row.refusalCount }}</td>
              <td :class="`${TD} eval-mono text-[12.5px] text-ink4`">{{ shortDateTime(row.createdAt) }}</td>
            </tr>
            <tr v-if="datasets.length === 0">
              <td colspan="5" class="px-[11px]">
                <EvalEmpty :title="meta.emptyTitle" :description="meta.emptyDescription" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div :class="FOOT_ROW">
        <span>共 {{ datasets.length }} 个版本</span>
        <span>语料 scripts/eval-corpus-30</span>
      </div>
    </section>

    <aside class="border-t-0 pt-0">
      <div class="mb-2 flex items-baseline justify-between gap-3">
        <h2 class="text-[13.5px] font-semibold text-ink">当前数据集</h2>
        <span class="eval-mono text-[10px] text-ink4">{{ current?.label ?? '—' }}</span>
      </div>
      <div class="grid grid-cols-[128px_1fr] border-t border-line">
        <div v-for="item in currentRows" :key="item.label" class="contents">
          <div class="border-b border-[#eff1f5] py-[7px] text-[12px] text-ink4">{{ item.label }}</div>
          <div class="eval-mono border-b border-[#eff1f5] py-[7px] text-[12.5px] text-ink2">{{ item.value }}</div>
        </div>
      </div>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { EvalDatasetVersionRow } from '@kore/share-type'
import EvalEmpty from './shared/EvalEmpty.vue'
import { FOOT_ROW, TABLE, TABLE_WRAP, TD, TD_RIGHT, TH, TH_RIGHT, THEAD_ROW } from './shared/eval-table'
import type { EvalPageMeta } from './eval-pages'

const props = defineProps<{ meta: EvalPageMeta; datasets: EvalDatasetVersionRow[] }>()

const current = computed(() => props.datasets.find((row) => row.current) ?? null)

const currentRows = computed(() => [
  { label: '来源', value: current.value?.source ?? '—' },
  { label: 'gold facts', value: current.value === null ? '—' : `${current.value.goldFactCount} 条` },
  { label: '判分方式', value: current.value?.judgeMethod ?? '—' }
])

function shortDateTime(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>
