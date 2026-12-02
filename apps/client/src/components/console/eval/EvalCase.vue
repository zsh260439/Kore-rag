<template>
  <div class="grid min-h-[600px] grid-cols-[278px_minmax(0,1fr)] overflow-hidden rounded-r2 border border-line bg-panel">
    <aside class="flex min-h-0 flex-col border-r border-line bg-[#fafbfc]">
      <div class="flex gap-[5px] border-b border-line px-2.5 py-[9px]">
        <button
          v-for="chip in CHIPS"
          :key="chip.value"
          type="button"
          class="flex h-7 items-center gap-1.5 rounded-r1 border px-[10px] text-[13px]"
          :class="filter === chip.value ? 'border-ink font-semibold text-ink' : 'border-line text-ink2'"
          @click="filter = chip.value"
        >
          {{ chip.label }}
          <span class="eval-mono text-[12px] text-ink4">{{ chip.value === 'all' ? cases.length : cases.filter((row) => row.passed === false).length }}</span>
        </button>
      </div>
      <div class="min-h-0 overflow-auto">
        <button
          v-for="row in visible"
          :key="row.id"
          type="button"
          class="block w-full border-b border-line px-2.5 py-[9px] text-left hover:bg-[#eef1f5]"
          :class="row.id === active?.id ? 'bg-panel shadow-[inset_2px_0_0_var(--color-accent)]' : ''"
          @click="select(row.id)"
        >
          <div class="flex items-center gap-1.5">
            <span class="eval-mono w-[52px] flex-none whitespace-nowrap text-[11.5px] text-ink3">{{ row.id }}</span>
            <span class="min-w-0 flex-1 truncate text-[12.5px] text-ink2">{{ row.question }}</span>
          </div>
          <div class="mt-[5px] flex items-center gap-1.5 pl-[58px] text-[11.5px] text-ink4">
            <span class="inline-flex h-[18px] items-center rounded-full border border-line bg-panel px-2 text-[11px]">{{ kindShort(row.kind) }}</span>
            <span
              class="inline-flex h-[22px] items-center gap-[6px] rounded-[3px] px-2 text-[12.5px]"
              :class="passTone(row.passed)"
            >
              <i class="size-[5px] rounded-full bg-current" />
              {{ passLabel(row.passed) }}
            </span>
            <span class="eval-mono ml-auto text-[11.5px]">{{ typeof row.score === 'number' ? row.score.toFixed(1) : '—' }}</span>
          </div>
        </button>
      </div>
      <div class="flex items-center justify-between border-t border-line px-2.5 pb-0 pt-2 text-[12.5px] text-ink4">
        <span>显示 {{ visible.length }} / {{ cases.length }}</span>
        <span>按题目顺序</span>
      </div>
    </aside>

    <div class="min-w-0 px-5 py-[18px]">
      <div v-if="detailLoading" class="case-detail-skeleton" role="status" aria-live="polite">
        <div class="sk-status">
          <b>正在读取 Case…</b>
          <span>正在加载问题、评分与证据</span>
        </div>
        <div class="sk-case-head">
          <div class="min-w-0 flex-1">
            <span class="skeleton" style="width: 72%; height: 15px"></span>
            <span class="skeleton" style="width: 34%; height: 8px; margin-top: 11px"></span>
          </div>
          <span class="skeleton" style="width: 48px; height: 28px; flex: none"></span>
        </div>
        <div class="sk-case-answer">
          <span class="skeleton" style="width: 100%; height: 9px"></span>
          <span class="skeleton" style="width: 92%; height: 9px; margin-top: 9px"></span>
          <span class="skeleton" style="width: 68%; height: 9px; margin-top: 9px"></span>
        </div>
        <div class="sk-case-section">
          <span class="skeleton" style="width: 92px; height: 9px"></span>
          <div v-for="n in 3" :key="n" class="sk-case-evidence">
            <span class="skeleton" style="width: 18px; height: 8px"></span>
            <div class="min-w-0 flex-1">
              <span class="skeleton" style="width: 58%; height: 9px"></span>
              <span class="skeleton" style="width: 84%; height: 8px; margin-top: 8px"></span>
            </div>
            <span class="skeleton" style="width: 28px; height: 8px"></span>
          </div>
        </div>
      </div>
      <template v-else-if="detail">
        <div class="mb-[14px] flex items-start gap-3 border-b border-line pb-3">
          <div class="min-w-0">
            <h2 class="max-w-[720px] text-[15px] font-semibold leading-[1.45] text-ink">{{ detail.question }}</h2>
            <div class="mt-1.5 flex gap-1.5">
              <span class="inline-flex h-[18px] items-center rounded-full border border-line bg-panel px-2 text-[11px] text-ink2">{{ kindLabel(detail.kind) }}</span>
              <span class="inline-flex h-[18px] items-center rounded-full border border-line bg-panel px-2 text-[11px] text-ink2">dataset {{ detail.datasetLabel }}</span>
              <span class="inline-flex h-[18px] items-center rounded-full border border-line bg-panel px-2 text-[11px] text-ink2">{{ detail.taskId || '—' }}</span>
            </div>
          </div>
          <div class="ml-auto flex-none text-right">
            <b class="eval-mono text-[22px] font-semibold" :class="detail.passed === null ? 'text-ink' : detail.passed ? 'text-ok' : 'text-err'">{{ typeof detail.score === 'number' ? detail.score.toFixed(1) : '—' }}</b>
            <span class="block text-[11.5px] text-ink4">judge score</span>
          </div>
        </div>

        <div class="mb-1 text-[10.5px] uppercase tracking-[0.06em] text-ink4">{{ detail.answerKind === 'ground_truth' ? '参考答案' : '模型回答' }}</div>
        <div class="mb-4 border-l-2 border-accent py-0.5 pl-3 text-[13.5px] leading-[1.75] text-ink2">
          <template v-for="(segment, index) in answerSegments" :key="index">
            <b v-if="segment.bold" class="font-semibold text-ink">{{ segment.text }}</b>
            <span v-else-if="segment.cite" class="eval-mono ml-px align-super text-[11.5px] text-accent">[{{ segment.text }}]</span>
            <template v-else>{{ segment.text }}</template>
          </template>
        </div>

        <div
          v-if="detail.why"
          class="mb-[14px] flex items-center gap-[10px] rounded-r1 border border-[rgba(192,51,43,.22)] bg-errbg px-3 py-[9px] text-[13px] text-[#7d2c24]"
        >
          <TriangleAlert :size="14" class="flex-none" />
          <span>失分原因：{{ detail.why }}</span>
        </div>

        <div class="mb-2 mt-4 flex items-center gap-2 text-[12px] uppercase tracking-[0.05em] text-ink4">
          <span>Trace · {{ detail.spans.length }} spans · {{ detail.spans.length === 0 ? '—' : `${(totalMs / 1000).toFixed(2)}s` }}</span>
          <button
            v-if="detail.runId"
            type="button"
            class="ml-auto flex h-6 items-center gap-1 rounded-full border border-line bg-panel px-2.5 text-[11.5px] normal-case tracking-normal text-ink2 hover:bg-sunk"
            @click="openTrace"
          >
            <ChartSpline :size="12" />
            在链路追踪中查看
          </button>
        </div>
        <div class="flex flex-col border-t border-line">
          <button
            v-for="(span, index) in detail.spans"
            :key="span.name"
            type="button"
            class="grid h-8 grid-cols-[88px_minmax(0,1fr)_62px] items-center gap-[10px] border-b border-[#eff1f5] text-left hover:bg-[#fafbfc]"
            :class="index === spanIndex ? 'bg-soft' : ''"
            @click="spanIndex = index"
          >
            <span class="pl-0.5 text-[12.5px] text-ink2">{{ span.name }}</span>
            <span class="relative h-[15px] rounded-[2px] bg-[#f4f6fa]">
              <i class="absolute top-[3px] h-2 rounded-[2px] bg-accent opacity-75" :style="{ left: `${offsetOf(index)}%`, width: `${Math.max(span.ms / totalMs * 100, 1.2)}%` }" />
            </span>
            <span class="eval-mono text-right text-[12px] text-ink3">{{ span.ms === 0 ? '—' : `${span.ms}ms` }}</span>
          </button>
        </div>
        <div class="mt-2 min-h-[33px] rounded-r1 border border-line bg-[#fafbfc] px-[10px] py-2 text-[12.5px] text-ink3">{{ detail.spans[spanIndex]?.note ?? '—' }}</div>

        <div class="mb-2 mt-4 text-[12px] uppercase tracking-[0.05em] text-ink4">证据 · Top {{ detail.evidence.length }}</div>
        <div class="grid border-t border-line">
          <div
            v-for="(item, index) in detail.evidence"
            :key="`${item.document}-${index}`"
            class="grid grid-cols-[22px_minmax(0,1fr)_58px] gap-[9px] border-b border-[#eff1f5] px-0.5 py-2.5 text-[12.5px]"
          >
            <span class="eval-mono pt-px text-[11.5px] text-ink4">{{ index + 1 }}</span>
            <div class="min-w-0">
              <b class="mb-0.5 block font-medium text-ink2">{{ item.document }}</b>
              <p class="line-clamp-2 leading-[1.5] text-ink3">{{ item.snippet }}</p>
            </div>
            <span class="eval-mono text-right text-[12px] text-ink3">{{ typeof item.score === 'number' ? item.score.toFixed(2) : '—' }}</span>
          </div>
          <div v-if="detail.evidence.length === 0" class="grid grid-cols-[22px_minmax(0,1fr)_58px] gap-[9px] px-0.5 py-2.5 text-[12.5px]">
            <span class="eval-mono pt-px text-[11.5px] text-ink4">—</span>
            <div>
              <b class="mb-0.5 block font-medium text-ink2">无检索证据</b>
              <p class="leading-[1.5] text-ink3">{{ detail.kind === 'refusal' ? '拒答类用例按策略直接拒答，不进入生成链路。' : '当前 Case 没有返回检索证据，可能尚未执行或检索为空。' }}</p>
            </div>
            <span class="eval-mono text-right text-[12px] text-ink3">—</span>
          </div>
        </div>
      </template>
      <EvalEmpty v-else :title="meta.emptyTitle" :description="meta.emptyDescription" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChartSpline, TriangleAlert } from 'lucide-vue-next'
import type { EvalCaseDetail, EvalCaseRow } from '@kore/share-type'
import { fetchEvalCase } from '@/api/eval'
import EvalEmpty from './shared/EvalEmpty.vue'
import type { EvalPageMeta } from './eval-pages'

const props = defineProps<{ meta: EvalPageMeta; cases: EvalCaseRow[]; taskId?: string | null }>()

const emit = defineEmits<{ openTrace: [detail: EvalCaseDetail] }>()

const CHIPS = [
  { value: 'all', label: '全部' },
  { value: 'fail', label: '失败' }
] as const

const filter = ref<'all' | 'fail'>('all')
const detail = ref<EvalCaseDetail | null>(null)
const detailLoading = ref(false)
const spanIndex = ref(0)
const active = computed(() => detail.value)

const visible = computed(() =>
  props.cases.filter((row) => filter.value === 'all' || row.passed === false)
)

const totalMs = computed(() =>
  Math.max(1, (detail.value?.spans ?? []).reduce((sum, span) => sum + span.ms, 0))
)

/** 答案来自 DB 的富文本（<b> + <span class="cite"> 引用编号），拆成 token 用模板渲染，避免 v-html 注入。 */
const answerSegments = computed(() => {
  const text = detail.value?.answer ?? ''
  const segments: Array<{ text: string; bold?: boolean; cite?: boolean }> = []
  const pattern = /<b>([\s\S]*?)<\/b>|<span class="cite">\[(\d+)\]<\/span>|\[(\d+)\]/g
  let cursor = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) segments.push({ text: text.slice(cursor, match.index) })
    if (match[1] !== undefined) segments.push({ text: match[1], bold: true })
    else segments.push({ text: match[2] ?? match[3], cite: true })
    cursor = match.index + match[0].length
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) })
  return segments
})

function offsetOf(index: number): number {
  const spans = detail.value?.spans ?? []
  const before = spans.slice(0, index).reduce((sum, span) => sum + span.ms, 0)
  return (before / totalMs.value) * 100
}

async function select(id: string) {
  spanIndex.value = 0
  detailLoading.value = true
  try {
    detail.value = await fetchEvalCase(id, props.taskId ?? undefined)
  } finally {
    detailLoading.value = false
  }
}

/** 只有存在真实 runId 才渲染入口；详情原样携带 runId 给链路页。 */
function openTrace() {
  if (detail.value !== null) emit('openTrace', detail.value)
}

function kindShort(kind: EvalCaseRow['kind']): string {
  return kind === 'fact' ? '事实' : kind === 'multi' ? '多跳' : '拒答'
}

function kindLabel(kind: EvalCaseRow['kind']): string {
  return kind === 'fact' ? '事实查找' : kind === 'multi' ? '多跳 / 对比' : '拒答'
}

function passLabel(passed: boolean | null): string {
  return passed === null ? '待判定' : passed ? '成功' : '失败'
}

function passTone(passed: boolean | null): string {
  return passed === null ? 'bg-sunk text-ink3' : passed ? 'bg-okbg text-ok' : 'bg-errbg text-err'
}

/** cases 由父级异步加载，首项到达后再取详情；组件挂载时 props 还是空数组。 */
watch(
  () => [props.cases[0]?.id, props.taskId] as const,
  (id) => {
    if (id[0] === undefined) {
      detail.value = null
      return
    }
    void select(id[0])
  },
  { immediate: true }
)

defineExpose({ select })
</script>

<style scoped>
.case-detail-skeleton {
  padding-top: 3px;
}

.sk-case-head {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--color-line);
}

.sk-case-answer {
  margin-top: 18px;
  padding-left: 14px;
  border-left: 2px solid var(--color-line2);
}

.sk-case-section {
  margin-top: 26px;
}

.sk-case-evidence {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 54px;
  border-bottom: 1px solid var(--color-line);
}

.sk-case-evidence:first-of-type {
  margin-top: 10px;
  border-top: 1px solid var(--color-line);
}
</style>
