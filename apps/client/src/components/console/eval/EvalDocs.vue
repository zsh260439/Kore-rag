<template>
  <div class="flex flex-col">
    <div :class="TABLE_WRAP">
      <table :class="TABLE">
        <thead>
          <tr :class="THEAD_ROW">
            <th :class="TH">文档</th>
            <th :class="TH_RIGHT">页 / 节</th>
            <th :class="TH_RIGHT">Chunks</th>
            <th :class="TH">状态</th>
            <th :class="TH_RIGHT">更新时间</th>
            <th :class="TH" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id" class="transition-colors hover:bg-sunk">
            <td :class="`${TD} max-w-[520px] overflow-hidden text-ellipsis whitespace-nowrap`">{{ row.name }}</td>
            <td :class="TD_RIGHT">{{ row.pageCount }}</td>
            <td :class="TD_RIGHT">{{ row.chunkCount }}</td>
            <td :class="TD">
              <span class="inline-flex h-[22px] items-center gap-1.5 rounded-[3px] px-2 text-[12.5px]" :class="statusTone(row.status)">
                <i class="size-[5px] rounded-full bg-current" />
                {{ statusLabel(row.status) }}
              </span>
            </td>
            <td :class="`${TD_RIGHT} eval-mono text-[12.5px] text-ink4`">{{ formatEvalTime(row.updatedAt, new Date()) }}</td>
            <td :class="`${TD} text-right text-ink4`"><MoreHorizontal :size="14" /></td>
          </tr>
          <tr v-if="rows.length === 0">
            <td colspan="6" class="px-[11px]">
              <EvalEmpty :title="meta.emptyTitle" :description="meta.emptyDescription" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div :class="FOOT_ROW">
      <span>{{ docs === null ? '—' : `共 ${rows.length} 篇 · 未索引 ${pending} 篇` }}</span>
      <span>缺失源文件 {{ docs === null ? '—' : docs.missingSourceCount }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { MoreHorizontal } from 'lucide-vue-next'
import type { EvalDocsResponse } from '@kore/share-type'
import { useToast } from '@/composables/use-toast'
import EvalEmpty from './shared/EvalEmpty.vue'
import { FOOT_ROW, TABLE, TABLE_WRAP, TD, TD_RIGHT, TH, TH_RIGHT, THEAD_ROW } from './shared/eval-table'
import { formatEvalTime } from './shared/eval-time'
import type { EvalPageMeta } from './eval-pages'
import { evalState, loadEvalState } from './eval-store'

const props = defineProps<{ meta: EvalPageMeta; docs: EvalDocsResponse | null }>()

const toast = useToast()
const rows = computed(() => props.docs?.documents ?? [])
const pending = computed(() => rows.value.filter((row) => row.status !== 'indexed').length)

async function sync() {
  await loadEvalState()
  toast.push(evalState.docs === null ? '文档库加载失败' : '已刷新文档库')
}

function statusLabel(status: string): string {
  if (status === 'indexed') return '成功'
  if (status === 'failed') return '失败'
  if (status === 'processing') return '处理中'
  return status || '—'
}

function statusTone(status: string): string {
  if (status === 'indexed') return 'bg-okbg text-ok'
  if (status === 'failed') return 'bg-errbg text-err'
  return 'bg-warnbg text-warn'
}

defineExpose({ sync })
</script>
