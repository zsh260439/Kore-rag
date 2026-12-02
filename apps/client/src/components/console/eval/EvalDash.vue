<template>
  <div class="flex flex-col">
    <section class="rounded-[14px] border border-line bg-panel px-5 pb-3 pt-[18px]" aria-label="版本综合分">
      <div class="flex items-start justify-between gap-4">
        <div>
          <h2 class="text-[15px] font-semibold tracking-[-0.01em] text-ink">版本综合分</h2>
        </div>
        <div class="text-right">
          <div class="flex items-baseline justify-end">
            <b class="text-[27px] font-[650] leading-none tracking-[-0.022em] tabular-nums text-ink">{{ vpassText }}</b>
            <span class="ml-0.5 text-[13px] text-ink3">%</span>
          </div>
          <em class="eval-mono mt-[5px] block text-[10.5px] not-italic leading-none text-ink4">{{ currentVersion }}</em>
        </div>
      </div>

      <div
        class="relative mx-7"
        :class="points.length === 0 ? 'mb-3 mt-3 h-[160px]' : 'mb-[30px] mt-[22px] h-[232px]'"
      >
        <template v-if="points.length > 0">
          <div
            v-for="tick in TICKS"
            :key="tick"
            class="absolute inset-x-0 h-px bg-line opacity-80"
            :style="{ top: `${100 - ((tick - 60) / 40) * 100}%` }"
          >
            <span class="eval-mono absolute -left-[26px] -top-1.5 text-[9.5px] leading-none text-ink4">{{ tick }}</span>
          </div>
        </template>

        <svg
          v-if="points.length > 1"
          class="absolute inset-0 h-full w-full overflow-visible"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path :d="areaPath" fill="rgba(23,107,117,.045)" />
          <path
            :d="linePath"
            fill="none"
            stroke="#176b75"
            stroke-width="1.6"
            vector-effect="non-scaling-stroke"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        </svg>

        <button
          v-for="point in points"
          :key="point.version.id"
          type="button"
          class="group absolute size-6 -translate-x-1/2 -translate-y-1/2"
          :class="point.last ? 'z-[2]' : ''"
          :style="{ left: `${point.x}%`, top: `${point.y}%` }"
          :aria-label="`版本 ${point.version.id}，综合分 ${point.score}`"
          @click="openVersion(point.version)"
        >
          <i
            class="absolute left-1/2 top-1/2 size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.6px] border-accent bg-panel transition-transform group-hover:scale-150"
            :class="point.last ? 'bg-accent shadow-[0_0_0_4px_rgba(23,107,117,.14)]' : 'group-hover:bg-accent'"
          />
          <span class="eval-mono absolute left-1/2 top-[calc(100%+4px)] -translate-x-1/2 text-[9.5px] text-ink4 group-hover:opacity-0">{{ point.version.id }}</span>
          <span
            class="pointer-events-none absolute bottom-[calc(100%+9px)] left-1/2 z-[3] -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-[5px] border border-line bg-panel px-[7px] py-[5px] text-center opacity-0 shadow-sh2 transition group-hover:translate-y-0 group-hover:opacity-100"
          >
            <b class="block text-[13px] font-[650] tabular-nums text-ink">{{ point.score }}%</b>
            <span class="text-[10.5px] text-ink4">{{ point.version.id }} · {{ shortDate(point.version.createdAt) }} · {{ point.version.kind }}</span>
          </span>
        </button>

        <div v-if="points.length === 0" class="grid h-full place-items-center">
          <div class="text-center">
            <b class="text-[13px] font-semibold text-ink2">还没有可对比的版本</b>
            <p class="mt-1 text-[12px] text-ink4">完成一次评测后，这里会显示版本综合分与趋势。</p>
            <button
              type="button"
              class="mt-3 h-[30px] rounded-r2 border border-accent bg-accent px-3 text-[12px] font-medium text-white transition-colors hover:bg-accent2"
              @click="emit('go', 'tasks')"
            >
              去创建第一个 run
            </button>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-[14px] border-t border-line pt-[11px] text-[11px] text-ink4">
        <span v-for="layer in layers" :key="layer.label">{{ layer.label }}层 {{ layer.weight }}%</span>
        <button
          v-if="current"
          type="button"
          class="ml-auto inline-flex items-center gap-1 text-[12px] text-accent"
          @click="openVersion(current)"
        >
          看这一版指标
          <ArrowRight :size="13" />
        </button>
      </div>
    </section>

    <div class="mt-[14px] grid grid-cols-[minmax(0,1.32fr)_minmax(0,1fr)] gap-[14px]">
      <section class="rounded-r4 border border-line bg-panel px-[14px] pb-[9px] pt-[13px]" aria-label="最近 run">
        <div class="mb-2 flex items-baseline justify-between gap-3">
          <h2 class="text-[13px] font-[650] text-ink">最近 run</h2>
          <button type="button" class="inline-flex items-center gap-1 text-[12px] text-accent" @click="emit('go', 'tasks')">
            全部
            <ArrowRight :size="13" />
          </button>
        </div>
        <div v-if="overview && overview.recentRuns.length > 0" class="overflow-x-auto">
          <table class="w-full border-collapse">
            <thead>
              <tr class="eval-mono text-[10px] uppercase tracking-[0.06em] text-ink4">
                <th class="h-9 border-b border-line px-[11px] text-left font-medium">Run</th>
                <th class="h-9 border-b border-line px-[11px] text-right font-medium">通过率</th>
                <th class="h-9 border-b border-line px-[11px] text-right font-medium">p95</th>
                <th class="h-9 border-b border-line px-[11px] text-right font-medium">成本</th>
                <th class="h-9 border-b border-line px-[11px] text-left font-medium">状态</th>
                <th class="h-9 border-b border-line px-[11px] text-right font-medium">开始</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="run in overview.recentRuns"
                :key="run.id"
                class="cursor-pointer transition-colors hover:bg-sunk"
                @click="emit('openTask', run.id)"
              >
                <td class="eval-mono h-[42px] border-b border-line px-[11px] text-[13px] text-ink2">{{ run.id }}</td>
                <td class="h-[42px] border-b border-line px-[11px] text-right tabular-nums text-[13px] text-ink2">{{ run.passRate === null ? '—' : `${run.passRate.toFixed(1)}%` }}</td>
                <td class="h-[42px] border-b border-line px-[11px] text-right tabular-nums text-[13px] text-ink2">{{ run.p95Seconds === null ? '—' : `${run.p95Seconds.toFixed(1)}s` }}</td>
                <td class="h-[42px] border-b border-line px-[11px] text-right tabular-nums text-[13px] text-ink2">¥{{ run.costCny.toFixed(2) }}</td>
                <td class="h-[42px] border-b border-line px-[11px]"><EvalStatusChip :status="run.status" /></td>
                <td class="eval-mono h-[42px] border-b border-line px-[11px] text-right text-[12px] text-ink4">{{ clock(run.startedAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="flex flex-col items-center justify-center px-5 py-8 text-center">
          <b class="text-[13px] font-semibold text-ink2">还没有 run</b>
          <p class="mt-1 max-w-[34ch] text-[12px] leading-[1.6] text-ink4">
            绑定配置、索引与数据集后，创建并运行第一个评测任务。
          </p>
          <button
            type="button"
            class="mt-3 h-[30px] rounded-r2 border border-accent bg-accent px-3 text-[12px] font-medium text-white transition-colors hover:bg-accent2"
            @click="emit('go', 'tasks')"
          >
            去评测
          </button>
        </div>
      </section>

      <aside class="rounded-r4 border border-line bg-panel px-[14px] pb-[9px] pt-[13px]" aria-label="成本构成">
        <div class="mb-2 flex items-baseline justify-between gap-3">
          <h2 class="text-[13px] font-[650] text-ink">成本构成</h2>
          <span class="eval-mono text-[10px] leading-none text-ink4">本月 {{ monthCost }}</span>
        </div>
        <div v-if="overview" class="flex flex-col gap-[10px]">
          <div
            v-for="row in overview.costBreakdown"
            :key="row.operation"
            class="grid grid-cols-[68px_minmax(0,1fr)_60px] items-center gap-[9px] text-[12.5px] text-ink2"
          >
            <span>{{ row.label }}</span>
            <div class="h-1.5 overflow-hidden rounded-[3px] bg-[#eef0f4]">
              <i class="block h-full rounded-[3px] bg-accent opacity-[.72]" :style="{ width: `${Math.round(row.share * 100)}%` }" />
            </div>
            <span class="eval-mono text-right text-[12px] text-ink3">¥{{ row.costCny.toFixed(1) }}</span>
          </div>
        </div>

        <div class="mb-2 mt-4 flex items-baseline justify-between gap-3">
          <h2 class="text-[13px] font-[650] text-ink">这一版</h2>
          <span class="eval-mono text-[10px] leading-none text-ink4">{{ current ? shortDate(current.createdAt) : '—' }}</span>
        </div>
        <div class="flex flex-col">
          <div
            v-for="item in scopeRows"
            :key="item.label"
            class="flex items-baseline justify-between gap-2 border-b border-[#f1f3ef] py-1.5 last:border-b-0"
          >
            <span class="text-[11.5px] text-ink4">{{ item.label }}</span>
            <b class="eval-mono text-[12px] font-semibold text-ink2">{{ item.value }}</b>
          </div>
        </div>
      </aside>
    </div>

    <Dialog :open="version !== null" @update:open="(value: boolean) => (value ? null : (version = null))">
      <DialogContent class="max-h-[88vh] w-[min(900px,94vw)] max-w-none gap-0 overflow-auto rounded-[14px] p-0">
        <div v-if="version" class="px-5 pb-4 pt-4">
          <div class="mb-3 flex items-center justify-between gap-3">
            <div class="flex items-center gap-[9px]">
              <b class="text-[17px] font-[650] tracking-[-0.012em] text-ink">{{ version.id }}</b>
              <span class="eval-mono rounded-[5px] border border-line px-[5px] py-[3px] text-[10.5px] text-ink4">{{ version.sha }}</span>
              <span class="rounded-full bg-soft px-[9px] py-[3.5px] text-[11px] text-accent">{{ version.kind }}</span>
            </div>
          </div>

          <div class="flex items-end gap-3 border-b border-line pb-3">
            <div class="flex items-baseline gap-0.5">
              <b class="text-[34px] font-[650] leading-none tracking-[-0.024em] tabular-nums text-ink">{{ version.vpass === null ? '—' : version.vpass.toFixed(1) }}</b>
              <span class="text-[14px] text-ink3">%</span>
            </div>
            <div class="pb-[5px] text-[12px] text-accent">{{ deltaText }}</div>
            <div class="eval-mono ml-auto pb-[5px] text-[11px] text-ink4">{{ shortDate(version.createdAt) }} · {{ durationText }}</div>
          </div>

          <div class="mt-4 grid grid-cols-2 gap-[14px]">
            <section v-for="group in versionGroups" :key="group.id" class="overflow-hidden rounded-r4 border border-line bg-panel">
              <header class="flex items-baseline gap-[9px] border-b border-line bg-[#fafbfc] px-[14px] py-[11px]">
                <b class="text-[12.5px] font-semibold text-ink">{{ group.label }}</b>
                <span class="eval-mono text-[11px] text-ink4">{{ group.weight }}</span>
                <span class="eval-mono ml-auto text-[15px] font-semibold text-ink">
                  {{ typeof group.score === 'number' ? group.score.toFixed(1) : '—' }}
                  <i v-if="typeof group.delta === 'number'" class="ml-[7px] text-[10.5px] not-italic" :class="group.delta >= 0 ? 'text-ok' : 'text-[#a4632f]'">{{ group.delta >= 0 ? '+' : '' }}{{ group.delta.toFixed(1) }}</i>
                </span>
              </header>
              <div
                v-for="metric in group.items"
                :key="metric.key"
                class="flex items-center justify-between gap-3 border-b border-[#f1f3ef] px-[14px] py-[9px] last:border-b-0"
              >
                <div class="flex min-w-0 flex-col gap-[3px]">
                  <span class="flex items-baseline gap-1.5 text-[12.5px] text-ink">
                    {{ metric.label }}
                    <em v-if="metric.sub" class="text-[11px] not-italic text-ink4">{{ metric.sub }}</em>
                  </span>
                  <span class="text-[10.5px] tracking-[0.01em] text-ink4">权重 {{ Math.round(metric.weight * 100) }}%</span>
                </div>
                <div class="flex flex-none items-baseline gap-[10px]">
                  <b class="eval-mono text-[14px] font-semibold text-ink">{{ metric.value }}</b>
                  <span class="eval-mono w-12 text-right text-[11px]" :class="metric.tone">{{ metric.delta }}</span>
                </div>
              </div>
            </section>
          </div>

          <div class="mt-4 grid grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] gap-x-[22px]">
            <div>
              <div class="mt-[14px] text-[10.5px] uppercase tracking-[0.07em] text-ink4">这次改了什么</div>
              <p class="mt-[7px] text-[13px] leading-[1.72] text-ink2">{{ version.opt }}</p>
              <div class="mt-[9px] flex flex-wrap gap-[5px]">
                <code v-for="file in files" :key="file" class="eval-mono rounded-[3px] bg-sunk px-[5px] py-[3px] text-[10.5px] text-ink3">{{ file }}</code>
              </div>
            </div>
            <div>
              <div class="mt-[14px] text-[10.5px] uppercase tracking-[0.07em] text-ink4">这次测试</div>
              <div class="mt-[7px] grid grid-cols-2 gap-x-4">
                <div v-for="item in versionScope" :key="item.label" class="flex items-baseline justify-between gap-2 border-b border-[#f1f3ef] py-[5px]">
                  <span class="text-[11.5px] text-ink4">{{ item.label }}</span>
                  <b class="eval-mono text-[12px] font-semibold text-ink2">{{ item.value }}</b>
                </div>
              </div>
            </div>
          </div>
          <div class="mt-[14px] flex items-center gap-[5px] text-[10.5px] text-ink4">
            <Clock :size="12" />
            耗时 {{ durationText }} · 成本 {{ versionCost === '—' ? '—' : `¥${versionCost}` }}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, Clock } from 'lucide-vue-next'
import {
  EVAL_METRIC_GROUPS,
  EVAL_METRIC_META,
  EVAL_METRIC_WEIGHTS,
  type EvalMetricVersionDetail,
  type EvalMetricVersionSummary,
  type EvalOverview
} from '@kore/share-type'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { fetchEvalMetricVersion } from '@/api/eval'
import EvalStatusChip from './shared/EvalStatusChip.vue'
import type { EvalPageMeta } from './eval-pages'

const props = defineProps<{
  meta: EvalPageMeta
  overview: EvalOverview | null
  versions: EvalMetricVersionSummary[]
}>()

const emit = defineEmits<{ go: [page: 'tasks']; openTask: [id: string] }>()

const TICKS = [60, 70, 80, 90, 100]

const version = ref<EvalMetricVersionDetail | null>(null)

const current = computed(() => props.versions.at(-1) ?? null)
const currentVersion = computed(() => current.value?.id ?? '暂无版本')
const vpassText = computed(() =>
  props.overview?.vpass === null || props.overview === null ? '—' : props.overview.vpass.toFixed(1)
)
const monthCost = computed(() =>
  props.overview === null ? '—' : `¥${props.overview.monthCostCny.toFixed(1)}`
)
const layers = computed(() => props.overview?.layers ?? [])

/** 纵轴 60–100，横轴按版本序号均分；点位置只由后端 vpass 决定。 */
const points = computed(() => {
  const rows = props.versions
  return rows.map((row, index) => ({
    version: row,
    score: row.vpass === null ? '—' : row.vpass.toFixed(1),
    x: rows.length > 1 ? (index / (rows.length - 1)) * 100 : 50,
    y: row.vpass === null ? 100 : 100 - ((row.vpass - 60) / 40) * 100,
    last: index === rows.length - 1
  }))
})

const linePath = computed(() =>
  points.value.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ')
)

const areaPath = computed(() => {
  const rows = points.value
  if (rows.length === 0) return ''
  return `${linePath.value} L${rows.at(-1)!.x.toFixed(2)} 102 L${rows[0].x.toFixed(2)} 102 Z`
})

const scopeRows = computed(() => {
  const scope = props.overview?.currentScope
  return [
    { label: '用例', value: scope?.caseCount === null || scope === undefined ? '—' : `${scope.caseCount}` },
    { label: 'token', value: scope?.tokensLabel ?? '—' },
    { label: '花费', value: scope?.costCny === null || scope === undefined ? '—' : `¥${scope.costCny.toFixed(2)}` },
    { label: '耗时', value: scope?.durationMs === null || scope === undefined ? '—' : formatDuration(scope.durationMs) }
  ]
})

const previous = computed(() => {
  const rows = props.versions
  const index = version.value === null ? -1 : rows.findIndex((row) => row.id === version.value!.id)
  return index > 0 ? rows[index - 1] : null
})

const deltaText = computed(() => {
  const currentScore = version.value?.vpass ?? null
  const previousScore = previous.value?.vpass ?? null
  if (currentScore === null) return '—'
  if (previousScore === null) return '首个版本，作为基线'
  const delta = currentScore - previousScore
  return `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} 较 ${previous.value!.id}`
})

const durationText = computed(() =>
  version.value === null ? '—' : formatDuration(version.value.durationMs)
)

const versionCost = computed(() =>
  version.value === null ? '—' : version.value.costCny.toFixed(2)
)

const files = computed(() => version.value?.files.split(' · ') ?? [])

const versionScope = computed(() => {
  const row = version.value
  if (row === null) return []
  return [
    { label: '规模', value: row.kind },
    { label: '用例', value: `${row.caseCount} 题` },
    { label: 'token', value: row.tokensLabel },
    { label: '花费', value: `¥${row.costCny.toFixed(2)}` }
  ]
})

/** 层分来自服务端 layers；这里只把原始值格式化成展示文本。 */
const versionGroups = computed(() => {
  const row = version.value
  if (row === null) return []
  const before = previous.value
  return EVAL_METRIC_GROUPS.map((group) => {
    const label = group.label.slice(0, 2)
    const layer = row.layers.find((item) => item.label === label) ?? null
    const previousLayer = before?.layers.find((item) => item.label === label) ?? null
    return {
      id: group.id,
      label: group.label,
      weight: layer === null ? '—' : `${layer.weight}%`,
      score: layer?.score ?? null,
      delta:
        layer?.score === null ||
        layer === null ||
        previousLayer?.score === null ||
        previousLayer === null
          ? null
          : layer.score - previousLayer.score,
      items: group.keys.map((key) => {
        const meta = EVAL_METRIC_META[key]
        const value = row.metrics[key]
        const beforeValue = before?.metrics[key] ?? null
        const delta = value === null || beforeValue === null ? null : value - beforeValue
        return {
          key,
          label: meta.label,
          sub: meta.sub,
          weight: EVAL_METRIC_WEIGHTS[key],
          value: value === null ? '—' : `${meta.unit === 'cny' ? '¥' : ''}${value.toFixed(meta.digits)}${meta.unit === '%' ? '%' : meta.unit === 's' ? 's' : ''}`,
          delta: delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta.toFixed(meta.digits)}`,
          tone: delta === null || delta === 0 ? 'text-ink4' : (meta.lower ? delta < 0 : delta > 0) ? 'text-ok' : 'text-[#a4632f]'
        }
      })
    }
  })
})

async function openVersion(row: EvalMetricVersionSummary) {
  version.value = await fetchEvalMetricVersion(row.id)
}

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000)
  return `${Math.floor(total / 60)}m${String(total % 60).padStart(2, '0')}s`
}

function shortDate(iso: string): string {
  const date = new Date(iso)
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function clock(iso: string): string {
  const date = new Date(iso)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}
</script>
