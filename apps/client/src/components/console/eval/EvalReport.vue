<template>
  <div class="flex flex-col">
    <div class="grid grid-cols-[minmax(0,1.62fr)_minmax(300px,0.9fr)] gap-[30px]">
      <section class="border-t border-line pt-4">
        <div class="mb-2 flex items-baseline justify-between gap-3">
          <h2 class="text-[13px] font-[650] text-ink">分数分布</h2>
          <span class="eval-mono text-[10px] text-ink4">{{ report === null ? '—' : report.caseCount }} 题 · 0.2 分档</span>
        </div>
        <div class="relative flex h-[142px] items-end gap-[14px] pb-0.5 pt-2">
          <div v-for="bucket in buckets" :key="bucket.label" class="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <span class="eval-mono text-[12px] text-ink2">{{ bucket.count }}</span>
            <div
              class="w-full max-w-[54px] rounded-t-[2px] transition-[height] duration-[400ms]"
              :class="bucket.count === 0 ? 'bg-err opacity-60' : 'bg-accent opacity-[.82]'"
              :style="{ height: `${Math.round((bucket.count / bucketMax) * 96)}%` }"
            />
            <span class="h-[15px] text-center text-[11.5px] leading-[15px] text-ink4">{{ bucket.label }}</span>
          </div>
          <div class="pointer-events-none absolute inset-x-0 bottom-6 h-px bg-line" />
        </div>
        <div class="flex items-center justify-between pt-[9px] text-[12.5px] text-ink4">
          <span>均分 {{ report !== null && typeof report.averageScore === 'number' ? report.averageScore.toFixed(2) : '—' }}</span>
          <span>失败 {{ report === null ? '—' : report.failureCount }} 题</span>
        </div>
      </section>

      <section class="border-t border-line pt-4">
        <div class="mb-2 flex items-baseline justify-between gap-3">
          <h2 class="text-[13px] font-[650] text-ink">分层</h2>
          <span class="eval-mono text-[10px] text-ink4">按题型</span>
        </div>
        <div v-if="report" :class="TABLE_WRAP">
          <table :class="TABLE">
            <thead>
              <tr :class="THEAD_ROW">
                <th :class="TH">类型</th>
                <th :class="TH_RIGHT">题数</th>
                <th :class="TH_RIGHT">通过</th>
                <th :class="TH_RIGHT">均分</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in report.types" :key="row.kind">
                <td :class="TD">{{ row.label }}</td>
                <td :class="TD_RIGHT">{{ row.count }}</td>
                <td :class="TD_RIGHT">{{ row.passed }}</td>
                <td :class="TD_RIGHT">{{ typeof row.averageScore === 'number' ? row.averageScore.toFixed(2) : '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <EvalEmpty v-else :title="meta.emptyTitle" :description="meta.emptyDescription" />
        <div :class="FOOT_ROW">
          <span>{{ worstText }}</span>
          <button type="button" class="inline-flex items-center gap-1 text-[12px] text-accent" @click="emit('go', 'case')">看失败 case <ArrowRight :size="13" /></button>
        </div>
      </section>
    </div>

    <section class="mt-6 border-t border-line pt-4">
      <div class="mb-2 flex items-baseline justify-between gap-3">
        <h2 class="text-[13px] font-[650] text-ink">失分归因</h2>
        <span class="eval-mono text-[10px] text-ink4">{{ report === null ? '—' : report.failureCount }} 题 · 按得分升序</span>
      </div>
      <div v-if="report && report.failures.length > 0" class="overflow-hidden rounded-r3 border border-line bg-panel">
        <div
          v-for="row in report.failures"
          :key="row.caseId"
          class="grid grid-cols-[52px_minmax(0,1fr)_44px_minmax(0,1.1fr)_auto] items-center gap-x-3 border-b border-[#f1f3ef] px-3.5 py-3 last:border-b-0"
        >
          <span class="eval-mono text-[12px] font-medium text-ink3">{{ row.caseId }}</span>
          <span class="truncate text-[13px] text-ink">{{ row.question }}</span>
          <span class="eval-mono text-right text-[13px] font-semibold text-[#a4632f]">{{ typeof row.score === 'number' ? row.score.toFixed(1) : '—' }}</span>
          <span class="truncate text-[12px] text-ink3">{{ row.why || '未记录原因' }}</span>
          <button type="button" class="inline-flex items-center gap-1 text-[12px] text-accent" @click="emit('openCase', row.caseId)">看链路 <ArrowRight :size="13" /></button>
        </div>
      </div>
      <EvalEmpty v-else-if="report === null" :title="meta.emptyTitle" :description="meta.emptyDescription" />
      <EvalEmpty v-else title="没有失败 case" description="当前 run 没有失败记录；未判定 case 不算通过" />
    </section>

    <div class="mt-4 flex items-center justify-between text-[12.5px] text-ink4">
      <span>指标分项按层看：总览 → 点最新一版 → 版本详情</span>
      <button type="button" class="inline-flex items-center gap-1 text-[12px] text-accent" @click="emit('go', 'dash')">去总览 <ArrowRight :size="13" /></button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight } from 'lucide-vue-next'
import type { EvalReport } from '@kore/share-type'
import EvalEmpty from './shared/EvalEmpty.vue'
import { FOOT_ROW, TABLE, TABLE_WRAP, TD, TD_RIGHT, TH, TH_RIGHT, THEAD_ROW } from './shared/eval-table'
import type { EvalPageMeta } from './eval-pages'

const props = defineProps<{ meta: EvalPageMeta; report: EvalReport | null }>()

const emit = defineEmits<{ go: [page: 'tasks' | 'case' | 'dash']; openCase: [id: string] }>()

const buckets = computed(() => props.report?.buckets ?? [])
const bucketMax = computed(() => Math.max(1, ...buckets.value.map((bucket) => bucket.count)))

const worstText = computed(() => {
  const rows = props.report?.types ?? []
  const scored = rows.filter((row) => row.averageScore !== null)
  const worst = scored.sort((left, right) => (left.averageScore as number) - (right.averageScore as number))[0]
  if (worst === undefined) return '—'
  return `${worst.label} 均分最低：${(worst.averageScore as number).toFixed(2)}`
})

async function exportMarkdown() {
  const row = props.report
  if (row === null) return
  const lines = [
    `# 评测报告 ${row.taskId}`,
    '',
    `- 配置：${row.configLabel}`,
    `- 索引：${row.indexLabel}`,
    `- 数据集：${row.datasetLabel}`,
    `- 题数：${row.caseCount}`,
    `- 均分：${typeof row.averageScore === 'number' ? row.averageScore.toFixed(2) : '—'}`,
    `- 失败：${row.failureCount}`,
    '',
    '| 档位 | 题数 |',
    '| --- | --- |',
    ...row.buckets.map((bucket) => `| ${bucket.label} | ${bucket.count} |`),
    '',
    '| 类型 | 题数 | 通过 | 均分 |',
    '| --- | --- | --- | --- |',
    ...row.types.map((type) => `| ${type.label} | ${type.count} | ${type.passed} | ${typeof type.averageScore === 'number' ? type.averageScore.toFixed(2) : '—'} |`),
    '',
    '| Case | 问题 | 分数 | 原因 |',
    '| --- | --- | --- | --- |',
    ...row.failures.map((failure) => `| ${failure.caseId} | ${failure.question} | ${failure.score ?? '—'} | ${failure.why} |`)
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${row.taskId}-report.md`
  anchor.click()
  URL.revokeObjectURL(url)
}

defineExpose({ exportMarkdown })
</script>
