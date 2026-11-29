<template>
  <div class="flex flex-col">
    <div :class="TABLE_WRAP">
      <table :class="TABLE">
        <thead>
          <tr :class="THEAD_ROW">
            <th :class="TH">项目</th>
            <th :class="TH">模型 / 供应商</th>
            <th :class="TH_RIGHT">单价</th>
            <th :class="TH_RIGHT">本月用量</th>
            <th :class="TH_RIGHT">金额</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in prices" :key="row.id" class="transition-colors hover:bg-sunk">
            <td :class="TD">{{ LABELS[row.operation] ?? row.operation }}</td>
            <td :class="`${TD} eval-mono text-[12.5px]`">{{ row.model }} · {{ row.provider }}</td>
            <td :class="TD_RIGHT">{{ row.unitLabel }}</td>
            <td :class="TD_RIGHT">{{ row.monthUsageLabel || '—' }}</td>
            <td :class="TD_RIGHT">{{ row.monthCostCny === null ? '—' : `¥${row.monthCostCny.toFixed(2)}` }}</td>
          </tr>
          <tr v-if="prices.length === 0">
            <td colspan="5" class="px-[11px]">
              <EvalEmpty :title="meta.emptyTitle" :description="meta.emptyDescription" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div :class="FOOT_ROW">
      <span>单价变更不影响历史 run 的已记账成本</span>
      <span>更新于 {{ updatedAt }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { EvalPriceRow } from '@kore/share-type'
import { syncEvalPrices } from '@/api/eval'
import { useToast } from '@/composables/use-toast'
import EvalEmpty from './shared/EvalEmpty.vue'
import { FOOT_ROW, TABLE, TABLE_WRAP, TD, TD_RIGHT, TH, TH_RIGHT, THEAD_ROW } from './shared/eval-table'
import type { EvalPageMeta } from './eval-pages'
import { refreshPrices } from './eval-store'

const props = defineProps<{ meta: EvalPageMeta; prices: EvalPriceRow[] }>()

const toast = useToast()
const LABELS: Record<string, string> = { generation: '生成', judge: 'Judge', embedding: 'Embedding', rerank: '重排' }
const updatedAt = computed(() => {
  if (props.prices.length === 0) return '—'
  const latest = props.prices.reduce((best, row) =>
    row.updatedAt > best.updatedAt ? row : best
  )
  const date = new Date(latest.updatedAt)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
})

async function sync() {
  const result = await syncEvalPrices()
  toast.push(result.ok ? '单价已刷新' : result.message)
  if (result.ok) await refreshPrices()
}

defineExpose({ sync })
</script>
