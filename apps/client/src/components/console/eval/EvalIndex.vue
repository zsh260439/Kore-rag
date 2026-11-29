<template>
  <div class="flex flex-col">
    <div :class="TABLE_WRAP">
      <table :class="TABLE">
        <thead>
          <tr :class="THEAD_ROW">
            <th :class="TH">版本</th>
            <th :class="TH">Embedding</th>
            <th :class="TH_RIGHT">维度</th>
            <th :class="TH_RIGHT">Chunk / Overlap</th>
            <th :class="TH_RIGHT">文档</th>
            <th :class="TH_RIGHT">Chunks</th>
            <th :class="TH">构建时间</th>
            <th :class="TH">状态</th>
            <th :class="TH" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in versions" :key="row.id" class="transition-colors hover:bg-sunk">
            <td :class="`${TD} eval-mono text-[13px]`">
              {{ row.label }}
              <span v-if="row.current" class="ml-1.5 inline-flex h-5 items-center rounded-[3px] border border-[rgba(23,107,117,.28)] bg-soft px-[7px] text-[12px] text-accent">当前</span>
            </td>
            <td :class="`${TD} eval-mono text-[12.5px]`">{{ row.embedding }}</td>
            <td :class="TD_RIGHT">{{ row.dimensions }}</td>
            <td :class="TD_RIGHT">{{ row.chunkSize }} / {{ row.overlap }}</td>
            <td :class="TD_RIGHT">{{ row.documentCount }}</td>
            <td :class="TD_RIGHT">{{ row.chunkCount.toLocaleString() }}</td>
            <td :class="`${TD} eval-mono text-[12.5px] text-ink4`">{{ shortDateTime(row.createdAt) }}</td>
            <td :class="TD">
              <span class="inline-flex h-[22px] items-center gap-1.5 rounded-[3px] px-2 text-[12.5px]" :class="STATUS_TONE[row.status]">
                <i class="size-[5px] rounded-full bg-current" />
                {{ STATUS_LABEL[row.status] }}
              </span>
            </td>
            <td :class="`${TD} text-right`">
              <span v-if="row.current" class="text-[12px] text-ink4">—</span>
              <button v-else type="button" class="h-7 rounded-[3px] px-1.5 text-[12.5px] text-ink3 hover:bg-[#eef1f5] hover:text-ink" @click="activate(row.id)">设为当前</button>
            </td>
          </tr>
          <tr v-if="versions.length === 0">
            <td colspan="9" class="px-[11px]">
              <EvalEmpty :title="meta.emptyTitle" :description="meta.emptyDescription" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div :class="FOOT_ROW">
      <span>{{ versions.length }} 个版本</span>
      <span>存储 {{ storageGb === null ? '—' : `${storageGb} GB` }}</span>
    </div>

    <Dialog :open="rebuildOpen" @update:open="rebuildOpen = $event">
      <DialogContent class="w-[min(660px,94vw)] max-w-none gap-0 overflow-hidden rounded-[14px] p-0">
        <div class="border-b border-line px-5 pb-3 pt-4">
          <b class="text-[15px] font-semibold text-ink">创建索引版本</b>
          <p class="mt-1 text-[12.5px] text-ink3">参数变更会生成新的索引版本，旧版本保留可回退。</p>
        </div>
        <div class="px-5 pb-1 pt-3">
          <div class="grid grid-cols-2 gap-x-6">
            <label class="mb-3 block">
              <span class="mb-1.5 block text-[12.5px] text-ink3">Embedding 模型</span>
              <input v-model="form.embedding" class="h-[33px] w-full rounded-[5px] border border-line2 bg-panel px-2.5 text-[13.5px] text-ink outline-none focus:border-accent" />
            </label>
            <label class="mb-3 block">
              <span class="mb-1.5 block text-[12.5px] text-ink3">切分策略</span>
              <input v-model="form.splitter" class="h-[33px] w-full rounded-[5px] border border-line2 bg-panel px-2.5 text-[13.5px] text-ink outline-none focus:border-accent" />
            </label>
            <label class="mb-3 block">
              <span class="mb-1.5 block text-[12.5px] text-ink3">维度</span>
              <input v-model.number="form.dimensions" type="number" class="h-[33px] w-full rounded-[5px] border border-line2 bg-panel px-2.5 text-[13.5px] text-ink outline-none focus:border-accent" />
            </label>
            <label class="mb-3 block">
              <span class="mb-1.5 block text-[12.5px] text-ink3">Chunk 大小</span>
              <input v-model.number="form.chunkSize" type="number" class="h-[33px] w-full rounded-[5px] border border-line2 bg-panel px-2.5 text-[13.5px] text-ink outline-none focus:border-accent" />
            </label>
            <label class="mb-3 block">
              <span class="mb-1.5 block text-[12.5px] text-ink3">重叠</span>
              <input v-model.number="form.overlap" type="number" class="h-[33px] w-full rounded-[5px] border border-line2 bg-panel px-2.5 text-[13.5px] text-ink outline-none focus:border-accent" />
            </label>
          </div>
          <div class="mt-2 grid grid-cols-[128px_1fr] border-t border-line">
            <div v-for="item in estimateRows" :key="item.label" class="contents">
              <div class="border-b border-[#eff1f5] py-1.5 text-[12px] text-ink4">{{ item.label }}</div>
              <div class="eval-mono border-b border-[#eff1f5] py-1.5 text-[12.5px] text-ink2">{{ item.value }}</div>
            </div>
          </div>
        </div>
        <div class="flex justify-end gap-2 border-t border-line px-5 pb-[14px] pt-3">
          <button type="button" class="flex h-[31px] items-center rounded-r2 border border-line2 bg-panel px-3 text-[12.5px] font-medium text-ink2 hover:bg-sunk" @click="rebuildOpen = false">取消</button>
          <button
            type="button"
            class="flex h-[31px] items-center rounded-r2 border border-accent bg-accent px-3 text-[12.5px] font-medium text-white hover:bg-accent2 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="!canCreate"
            @click="createVersion"
          >创建并设为当前</button>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { EvalIndexVersionRow } from '@kore/share-type'
import { createEvalIndexVersion, setEvalIndexCurrent } from '@/api/eval'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useToast } from '@/composables/use-toast'
import EvalEmpty from './shared/EvalEmpty.vue'
import { FOOT_ROW, TABLE, TABLE_WRAP, TD, TD_RIGHT, TH, TH_RIGHT, THEAD_ROW } from './shared/eval-table'
import type { EvalPageMeta } from './eval-pages'
import { refreshIndexVersions } from './eval-store'

const props = defineProps<{ meta: EvalPageMeta; versions: EvalIndexVersionRow[] }>()

const toast = useToast()
const rebuildOpen = ref(false)

const current = computed(() => props.versions.find((row) => row.current) ?? null)
/** 当前索引版本的存储占用；未构建或无当前版本时为 —。 */
const storageGb = computed(() =>
  current.value === null || current.value.status !== 'ok'
    ? null
    : (current.value.storageBytes / 1024 ** 3).toFixed(1)
)

const form = reactive({
  embedding: '',
  dimensions: null as number | null,
  chunkSize: null as number | null,
  overlap: null as number | null,
  splitter: ''
})

/**
 * 弹窗只展示当前索引的真实规模；耗时与费用没有构建基准表，显示 — 而不是编造估值。
 */
const estimateRows = computed(() => {
  const row = current.value
  return [
    { label: '影响文档', value: row === null || row.status !== 'ok' ? '—' : `${row.documentCount} 篇` },
    { label: '当前 chunk', value: row === null || row.status !== 'ok' ? '—' : `${row.chunkCount}` },
    { label: '耗时', value: '—' },
    { label: '费用', value: '—' }
  ]
})

const canCreate = computed(
  () =>
    form.embedding.trim() !== '' &&
    form.splitter.trim() !== '' &&
    form.dimensions !== null && form.dimensions > 0 &&
    form.chunkSize !== null && form.chunkSize > 0 &&
    form.overlap !== null && form.overlap >= 0 &&
    form.overlap < form.chunkSize
)

const STATUS_LABEL = { ok: '成功', dirty: '待构建', err: '失败' }
const STATUS_TONE = { ok: 'bg-okbg text-ok', dirty: 'bg-warnbg text-warn', err: 'bg-errbg text-err' }

function openRebuild() {
  const row = current.value
  // 无当前索引时不预填任何模型或参数，避免把历史版本值当成产品默认值。
  form.embedding = row?.embedding ?? ''
  form.dimensions = row?.dimensions ?? null
  form.chunkSize = row?.chunkSize ?? null
  form.overlap = row?.overlap ?? null
  form.splitter = row?.splitter ?? ''
  rebuildOpen.value = true
}

async function createVersion() {
  const { embedding, dimensions, chunkSize, overlap, splitter } = form
  if (dimensions === null || chunkSize === null || overlap === null) return
  const result = await createEvalIndexVersion({
    embedding, dimensions, chunkSize, overlap, splitter
  })
  toast.push(result.ok ? `已创建索引 ${result.label}` : result.message)
  rebuildOpen.value = false
  if (result.ok) await refreshIndexVersions()
}

async function activate(id: string) {
  const result = await setEvalIndexCurrent(id)
  toast.push(result.ok ? `已设为当前 ${result.label}` : result.message)
  if (result.ok) await refreshIndexVersions()
}

async function copyParams() {
  const row = current.value
  if (row === null) return
  await navigator.clipboard.writeText(
    JSON.stringify(
      { embedding: row.embedding, dimensions: row.dimensions, chunkSize: row.chunkSize, overlap: row.overlap, splitter: row.splitter },
      null,
      2
    )
  )
  toast.push('已复制当前索引参数')
}

function shortDateTime(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

defineExpose({ openRebuild, copyParams })
</script>
