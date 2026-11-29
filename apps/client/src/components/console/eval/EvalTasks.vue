<template>
  <div class="flex flex-col">
    <div class="mb-[10px] flex items-center gap-[6px]" aria-label="状态筛选">
      <button
        v-for="chip in CHIPS"
        :key="chip.value"
        type="button"
        class="flex h-7 items-center gap-1.5 rounded-r1 border px-[10px] text-[13px] transition-colors"
        :class="
          filter === chip.value
            ? 'border-ink font-semibold text-ink'
            : 'border-line text-ink2 hover:border-line2 hover:text-ink'
        "
        @click="filter = chip.value"
      >
        {{ chip.label }}
        <span class="eval-mono text-[12px]" :class="filter === chip.value ? 'text-ink3' : 'text-ink4'">{{ countOf(chip.value) }}</span>
      </button>
      <div class="flex-1" />
    </div>

    <div :class="TABLE_WRAP">
      <table :class="TABLE">
        <thead>
          <tr :class="THEAD_ROW">
            <th :class="TH">Run</th>
            <th :class="TH">配置</th>
            <th :class="TH">索引</th>
            <th :class="TH">数据集</th>
            <th :class="TH">状态</th>
            <th :class="`${TH} w-[142px]`">进度</th>
            <th :class="TH_RIGHT">通过率</th>
            <th :class="TH_RIGHT">p95</th>
            <th :class="TH_RIGHT">成本</th>
            <th :class="TH_RIGHT">开始</th>
            <th :class="TH" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="run in visibleRuns"
            :key="run.id"
            class="cursor-pointer transition-colors hover:bg-sunk"
            :class="activeId === run.id ? 'bg-soft' : ''"
            @click="openRun(run)"
          >
            <td :class="`${TD} eval-mono text-[13px]`">{{ run.id }}</td>
            <td :class="`${TD} eval-mono text-[12.5px]`">{{ run.configLabel }}</td>
            <td :class="`${TD} eval-mono text-[12.5px]`">{{ run.indexLabel }}</td>
            <td :class="`${TD} eval-mono text-[12.5px]`">{{ run.datasetLabel }}</td>
            <td :class="TD"><EvalStatusChip :status="run.status" /></td>
            <td :class="TD">
              <div class="flex min-w-[110px] items-center gap-2">
                <div class="h-[3px] flex-1 overflow-hidden rounded-[2px] bg-[#e8ebf1]">
                  <i
                    class="block h-full rounded-[2px] transition-[width] duration-[450ms]"
                    :class="run.status === 'ok' ? 'bg-ok' : run.status === 'err' ? 'bg-err' : 'bg-accent'"
                    :style="{ width: `${run.progress}%` }"
                  />
                </div>
                <span class="eval-mono w-[30px] text-right text-[12.5px] text-ink3">{{ run.progress }}%</span>
              </div>
            </td>
            <td :class="`${TD_RIGHT} ${run.passRate === null ? 'text-ink4' : ''}`">
              {{ run.passRate === null ? '—' : `${run.passRate.toFixed(1)}%` }}
            </td>
            <td :class="`${TD_RIGHT} ${run.p95Seconds === null ? 'text-ink4' : ''}`">
              {{ run.p95Seconds === null ? '—' : `${run.p95Seconds.toFixed(1)}s` }}
            </td>
            <td :class="TD_RIGHT">¥{{ run.costCny.toFixed(2) }}</td>
            <td :class="`${TD_RIGHT} eval-mono text-[12.5px] text-ink4`">{{ startLabel(run.startedAt) }}</td>
            <td :class="`${TD} text-right text-ink4`"><ChevronRight :size="13" /></td>
          </tr>
          <tr v-if="visibleRuns.length === 0">
            <td colspan="11" class="px-[11px]">
              <EvalEmpty :title="meta.emptyTitle" :description="meta.emptyDescription" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div :class="FOOT_ROW">
      <span>共 {{ visibleRuns.length }} 条</span>
    </div>

    <section class="mb-[26px] mt-[30px] pt-4" aria-label="执行器">
      <div class="mb-2 flex items-baseline justify-between gap-3">
        <h2 class="text-[13.5px] font-semibold text-ink">执行器</h2>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div v-for="slot in slots" :key="slot.key" class="rounded-r2 border bg-panel px-[14px] py-3" :class="slot.run ? 'border-line' : 'border-dashed border-line'">
          <div class="flex items-center gap-[7px]">
            <template v-if="slot.run">
              <span class="eval-mono text-[12.5px] text-ink">{{ slot.run.id }}</span>
              <EvalStatusChip :status="slot.run.status" />
            </template>
            <span v-else class="inline-flex h-[22px] items-center gap-1.5 rounded-[3px] bg-sunk px-2 text-[12.5px] text-ink3">
              <i class="size-[5px] rounded-full bg-idle" />
              空闲
            </span>
          </div>
          <template v-if="slot.run">
            <div class="my-[11px] flex items-center justify-between gap-3">
              <div><b class="text-[14px] font-semibold text-ink">{{ slot.run.stage || '—' }}</b> <span class="text-[12.5px] text-ink3">{{ slot.done }} / {{ slot.total }} 题</span></div>
            </div>
            <div class="h-[5px] overflow-hidden rounded-[3px] bg-[#e8ebf1]">
              <i class="block h-full rounded-[3px] bg-accent" :style="{ width: `${slot.run.progress}%` }" />
            </div>
            <div class="mt-[7px] flex justify-between text-[12px] text-ink4">
              <span>config {{ slot.run.configLabel }} · index {{ slot.run.indexLabel }} · dataset {{ slot.run.datasetLabel }}</span>
              <span>已用 {{ elapsed(slot.run) }}</span>
            </div>
          </template>
          <template v-else>
            <div class="mb-[18px] mt-4 text-[13px] text-ink4">等待队列任务</div>
            <div class="flex justify-between text-[12px] text-ink4"><span>—</span><span>—</span></div>
          </template>
        </div>
      </div>
    </section>

    <Dialog :open="detail !== null" @update:open="(value: boolean) => (value ? null : (detail = null))">
      <DialogContent class="w-[min(680px,94vw)] max-w-none gap-0 overflow-hidden rounded-[14px] p-0">
        <div v-if="detail">
          <div class="flex items-start gap-[10px] border-b border-line px-5 pb-3 pt-4">
            <div>
              <b class="text-[15px] font-semibold text-ink">{{ detail.run.id }}</b>
              <p class="mt-[3px] text-[12.5px] text-ink3">{{ detail.run.stage || '已完成' }} · {{ startLabel(detail.run.startedAt) }}</p>
            </div>
            <EvalStatusChip :status="detail.run.status" class="mt-0.5" />
          </div>
          <div class="px-5 pb-1 pt-[14px]">
            <div class="mb-[9px] flex items-end justify-between">
              <div class="eval-mono text-[30px] font-semibold leading-none tracking-[-0.02em] text-ink">
                {{ detail.run.progress }}<span class="text-[14px] text-ink4">%</span>
              </div>
              <div class="text-right text-[12.5px] text-ink3">{{ doneLabel }}</div>
            </div>
            <div class="h-[5px] overflow-hidden rounded-[3px] bg-[#e8ebf1]">
              <i
                class="block h-full rounded-[3px]"
                :class="detail.run.status === 'ok' ? 'bg-ok' : detail.run.status === 'err' ? 'bg-err' : 'bg-accent'"
                :style="{ width: `${detail.run.progress}%` }"
              />
            </div>

            <div class="mb-2 mt-[15px] text-[12px] uppercase tracking-[0.05em] text-ink4">阶段耗时</div>
            <div class="flex flex-col border-t border-line">
              <div
                v-for="stage in detail.stages"
                :key="stage.name"
                class="grid h-7 grid-cols-[78px_minmax(0,1fr)_58px] items-center gap-[10px] border-b border-[#eff1f5]"
              >
                <div class="pl-0.5 text-[12.5px] text-ink2">{{ stage.name }}</div>
                <div class="relative h-[15px] rounded-[2px] bg-[#f4f6fa]">
                  <i class="absolute left-0 top-[3px] h-2 rounded-[2px] bg-accent opacity-75" :style="{ width: `${stage.ms === 0 ? 0 : Math.max(4, (stage.ms / totalMs) * 100)}%` }" />
                </div>
                <div class="eval-mono text-right text-[12px] text-ink3">{{ stage.ms === 0 ? '—' : `${stage.ms}ms` }}</div>
              </div>
            </div>
            <div class="mt-2 min-h-[33px] rounded-r1 border border-line bg-[#fafbfc] px-[10px] py-2 text-[12.5px] text-ink3">{{ detail.bottleneck }}</div>

            <div class="grid grid-cols-2 gap-x-[26px]">
              <div>
                <div class="mb-2 mt-[15px] text-[12px] uppercase tracking-[0.05em] text-ink4">绑定版本</div>
                <div class="grid grid-cols-[66px_minmax(0,1fr)] border-t border-line">
                  <div v-for="item in bindings" :key="item.label" class="contents">
                    <div class="border-b border-[#eff1f5] py-1.5 text-[12px] text-ink4">{{ item.label }}</div>
                    <div class="truncate border-b border-[#eff1f5] py-1.5 text-[12.5px] text-ink2">{{ item.value }}</div>
                  </div>
                </div>
              </div>
              <div>
                <div class="mb-2 mt-[15px] text-[12px] uppercase tracking-[0.05em] text-ink4">成本</div>
                <div class="grid grid-cols-[66px_minmax(0,1fr)] border-t border-line">
                  <div v-for="item in costs" :key="item.label" class="contents">
                    <div class="border-b border-[#eff1f5] py-1.5 text-[12px] text-ink4">{{ item.label }}</div>
                    <div class="border-b border-[#eff1f5] py-1.5 text-[12.5px] text-ink2" :class="item.total ? 'font-semibold text-ink' : ''">{{ item.value }}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2 px-5 pb-[14px] pt-3">
            <button type="button" class="flex h-[31px] items-center gap-1.5 rounded-r2 border border-line2 bg-panel px-3 text-[12.5px] font-medium text-ink2 hover:bg-sunk" @click="cancel">
              <Pause :size="13" />中断
            </button>
            <button type="button" class="flex h-[31px] items-center gap-1.5 rounded-r2 border border-line2 bg-panel px-3 text-[12.5px] font-medium text-ink2 hover:bg-sunk" @click="resume">
              <Play :size="13" />续跑
            </button>
            <div class="flex-1" />
            <button type="button" class="flex h-[31px] items-center gap-1.5 rounded-r2 border border-line2 bg-panel px-3 text-[12.5px] font-medium text-ink2 hover:bg-sunk" @click="copy">
              <Copy :size="13" />复制
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronRight, Copy, Pause, Play } from 'lucide-vue-next'
import type { EvalRunRow, EvalTaskDetail } from '@kore/share-type'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { cancelEvalTask, fetchEvalTask, resumeEvalTask } from '@/api/eval'
import { useToast } from '@/composables/use-toast'
import EvalEmpty from './shared/EvalEmpty.vue'
import EvalStatusChip from './shared/EvalStatusChip.vue'
import { FOOT_ROW, TABLE, TABLE_WRAP, TD, TD_RIGHT, TH, TH_RIGHT, THEAD_ROW } from './shared/eval-table'
import { formatEvalTime } from './shared/eval-time'
import type { EvalPageMeta } from './eval-pages'
import { refreshTasks } from './eval-store'

const props = defineProps<{ meta: EvalPageMeta; tasks: EvalRunRow[] }>()

const toast = useToast()

const CHIPS = [
  { value: 'all', label: '全部' },
  { value: 'running', label: '运行中' },
  { value: 'ok', label: '成功' },
  { value: 'err', label: '失败' },
  { value: 'stop', label: '已停止' }
] as const

const filter = ref<(typeof CHIPS)[number]['value']>('all')
const detail = ref<EvalTaskDetail | null>(null)
const activeId = computed(() => detail.value?.run.id ?? '')

const visibleRuns = computed(() =>
  props.tasks.filter((run) => filter.value === 'all' || run.status === filter.value)
)

/** 执行器固定 2 槽（03 EVAL-06）：运行中任务按开始时间占用，其余为空闲。 */
const slots = computed(() => {
  const running = props.tasks.filter((run) => run.status === 'running').slice(0, 2)
  return [0, 1].map((index) => {
    const run = running[index] ?? null
    return {
      key: `slot-${index}`,
      run,
      done: run === null ? 0 : Math.round(30 * (run.progress / 100)),
      total: 30
    }
  })
})

const totalMs = computed(() => detail.value?.stages.reduce((sum, stage) => sum + stage.ms, 0) ?? 1)

const doneLabel = computed(() => {
  const row = detail.value
  if (row === null) return ''
  const total = row.stages[0]?.totalCount ?? 0
  if (row.run.status === 'ok') return `${total} / ${total} 题`
  const done = Math.round((total * row.run.progress) / 100)
  return row.run.status === 'running'
    ? `${done} / ${total} 题 · 剩余约 ${Math.max(1, Math.round(((total - done) * 9.2) / 60))} 分钟`
    : `中断于 ${done} / ${total} 题`
})

const bindings = computed(() => {
  const row = detail.value
  if (row === null) return []
  return [
    { label: '配置', value: row.bindings.config },
    { label: '索引', value: row.bindings.index },
    { label: '数据集', value: row.bindings.dataset },
    { label: '预设', value: row.bindings.preset }
  ]
})

const costs = computed(() => {
  const row = detail.value
  if (row === null) return []
  return [
    { label: '生成', value: `¥${row.cost.generation.toFixed(2)}`, total: false },
    { label: 'Judge', value: `¥${row.cost.judge.toFixed(2)}`, total: false },
    { label: '检索', value: `¥${row.cost.retrieval.toFixed(2)}`, total: false },
    { label: '合计', value: `¥${row.cost.total.toFixed(2)}`, total: true }
  ]
})

function countOf(value: string): number {
  return value === 'all' ? props.tasks.length : props.tasks.filter((run) => run.status === value).length
}

async function openRun(run: EvalRunRow) {
  detail.value = await fetchEvalTask(run.id)
}

async function cancel() {
  if (detail.value === null) return
  const result = await cancelEvalTask(detail.value.run.id)
  toast.push(result.ok ? '已发送中断信号' : result.message)
  detail.value = await fetchEvalTask(detail.value.run.id)
  await refreshTasks()
}

async function resume() {
  if (detail.value === null) return
  const result = await resumeEvalTask(detail.value.run.id)
  toast.push(result.ok ? '续跑已排队' : result.message)
  detail.value = await fetchEvalTask(detail.value.run.id)
  await refreshTasks()
}

async function copy() {
  if (detail.value === null) return
  await navigator.clipboard.writeText(detail.value.run.id)
  toast.push('已复制 run ID')
}

/** 种子 run 是 Demo 固定时钟：跨天的行直接写「昨天 HH:mm」，其余只显示时分。 */
function startLabel(iso: string): string {
  return formatEvalTime(iso, new Date())
}

/** 已用时长取 run 自身的阶段耗时（p95 × 已完成题数），不读系统时钟，避免种子数据随时间漂移。 */
function elapsed(run: EvalRunRow): string {
  const perQuestionMs = run.p95Seconds === null ? 9200 : run.p95Seconds * 1000
  const totalSeconds = Math.max(1, Math.round((perQuestionMs * Math.round(30 * (run.progress / 100))) / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  return `${hours > 0 ? `${hours}h ` : ''}${Math.floor((totalSeconds % 3600) / 60)}m ${totalSeconds % 60}s`
}
</script>
