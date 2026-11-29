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
        <span>来源 {{ current?.source ?? '—' }}</span>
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

    <Dialog :open="importOpen" @update:open="importOpen = $event">
      <DialogContent class="w-[min(660px,94vw)] max-w-none gap-0 overflow-hidden rounded-[14px] p-0">
        <div class="border-b border-line px-5 pb-3 pt-4">
          <b class="text-[15px] font-semibold text-ink">导入用例</b>
          <p class="mt-1 text-[12.5px] text-ink3">每行一个 JSON 对象，必填 key / question / kind(fact|multi|refusal)</p>
        </div>
        <div class="px-5 pb-1 pt-3">
          <label class="mb-3 block">
            <span class="mb-1.5 block text-[12.5px] text-ink3">数据集名称</span>
            <input
              v-model="importName"
              aria-label="数据集名称"
              class="h-[33px] w-full rounded-[5px] border border-line2 bg-panel px-2.5 text-[13.5px] text-ink outline-none focus:border-accent"
            />
          </label>
          <label class="mb-3 block">
            <span class="mb-1.5 block text-[12.5px] text-ink3">用例 JSONL</span>
            <textarea
              v-model="importBody"
              aria-label="用例 JSONL"
              spellcheck="false"
              class="h-[220px] w-full resize-none rounded-[5px] border border-line2 bg-panel px-2.5 py-2 text-[12.5px] leading-[1.7] text-ink outline-none focus:border-accent"
            />
          </label>
        </div>
        <div class="flex justify-end gap-2 border-t border-line px-5 pb-[14px] pt-3">
          <button type="button" class="flex h-[31px] items-center rounded-r2 border border-line2 bg-panel px-3 text-[12.5px] font-medium text-ink2 hover:bg-sunk" @click="importOpen = false">取消</button>
          <button type="button" class="flex h-[31px] items-center rounded-r2 border border-accent bg-accent px-3 text-[12.5px] font-medium text-white hover:bg-accent2" @click="submitImport">导入</button>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { EvalDatasetVersionRow, ImportEvalCasesBody } from '@kore/share-type'
import { importEvalCases } from '@/api/eval'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useToast } from '@/composables/use-toast'
import EvalEmpty from './shared/EvalEmpty.vue'
import { FOOT_ROW, TABLE, TABLE_WRAP, TD, TD_RIGHT, TH, TH_RIGHT, THEAD_ROW } from './shared/eval-table'
import type { EvalPageMeta } from './eval-pages'
import { refreshDatasets } from './eval-store'

const props = defineProps<{ meta: EvalPageMeta; datasets: EvalDatasetVersionRow[] }>()

const toast = useToast()
const importOpen = ref(false)
const importName = ref('')
const importBody = ref('')

const current = computed(() => props.datasets.find((row) => row.current) ?? null)

const currentRows = computed(() => [
  { label: '来源', value: current.value?.source ?? '—' },
  {
    label: 'gold facts',
    value:
      current.value === null || current.value.goldFactCount === 0
        ? '—'
        : `${current.value.goldFactCount} 条`
  },
  { label: '判分方式', value: current.value?.judgeMethod ?? '—' }
])

function shortDateTime(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function openImport() {
  importOpen.value = true
}

async function submitImport() {
  const lines = importBody.value.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '')
  if (lines.length === 0) {
    toast.push('用例 JSONL 不能为空')
    return
  }
  const cases: ImportEvalCasesBody['cases'] = []
  for (const [index, line] of lines.entries()) {
    let parsed: unknown
    try {
      parsed = JSON.parse(line)
    } catch {
      toast.push(`第 ${index + 1} 行不是合法 JSON`)
      return
    }
    if (typeof parsed !== 'object' || parsed === null) {
      toast.push(`第 ${index + 1} 行缺少 question 或 kind 非法`)
      return
    }
    const row = parsed as { key?: unknown; question?: unknown; kind?: unknown }
    if (
      typeof row.key !== 'string' ||
      row.key === '' ||
      typeof row.question !== 'string' ||
      row.question === '' ||
      (row.kind !== 'fact' && row.kind !== 'multi' && row.kind !== 'refusal')
    ) {
      toast.push(`第 ${index + 1} 行缺少 question 或 kind 非法`)
      return
    }
    cases.push({
      key: row.key,
      question: row.question,
      kind: row.kind,
      answer: '',
      score: null,
      passed: null,
      why: '',
      evidence: []
    })
  }
  const result = await importEvalCases({ name: importName.value.trim(), cases })
  toast.push(result.ok ? `已导入 ${result.label}` : result.message)
  if (result.ok) {
    importOpen.value = false
    importName.value = ''
    importBody.value = ''
    await refreshDatasets()
  }
}

defineExpose({ openImport })
</script>
