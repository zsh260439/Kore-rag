<template>
  <main class="eval-shell flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
    <div class="flex min-h-0 flex-1 flex-col">
      <div class="sticky top-0 z-[5] border-b border-line bg-bg">
        <div class="mx-auto flex h-[48px] w-full max-w-[1080px] items-center gap-2 px-8">
          <nav class="flex flex-none items-center gap-0.5 rounded-full bg-sunk p-0.5" aria-label="评测分区">
            <button
              v-for="group in EVAL_GROUPS"
              :key="group.id"
              type="button"
              class="h-7 rounded-full px-3 text-[12px] transition-colors"
              :class="
                activeGroup === group.id
                  ? 'bg-panel font-semibold text-ink shadow-sh1'
                  : 'font-medium text-ink3 hover:text-ink'
              "
              :aria-current="activeGroup === group.id ? 'page' : undefined"
              @click="goGroup(group.id)"
            >
              {{ group.label }}
            </button>
          </nav>
          <span class="mx-1 h-4 w-px flex-none bg-line" aria-hidden="true" />
          <nav class="flex min-w-0 flex-1 items-center gap-[2px] overflow-x-auto" aria-label="当前分区页面">
            <button
              v-for="page in visiblePages"
              :key="page.id"
              type="button"
              class="relative flex h-8 shrink-0 items-center rounded-r2 px-[9px] text-[12.5px] transition-colors"
              :class="
                current === page.id
                  ? 'font-semibold text-ink after:absolute after:bottom-[-1px] after:left-[11px] after:right-[11px] after:h-[1.5px] after:rounded-[2px] after:bg-accent'
                  : 'text-ink3 hover:bg-tint hover:text-ink'
              "
              :aria-selected="current === page.id"
              role="tab"
              @click="go(page.id)"
            >
              {{ page.label }}
              <span v-if="tabCount(page.id) > 0" class="eval-mono ml-1.5 text-[10.5px] text-ink4">{{ tabCount(page.id) }}</span>
            </button>
          </nav>
        </div>
      </div>

      <section class="flex min-h-0 min-w-0 flex-1 flex-col">
        <div class="min-h-0 flex-1 overflow-y-auto">
          <div class="mx-auto w-full max-w-[1080px] px-8 pb-14 pt-[26px]" :data-eval-page="current">
            <header class="mb-[22px] flex items-end justify-between gap-5">
              <div class="min-w-0">
                <h1 class="mt-[6px] text-[24px] leading-[30px] font-[650] tracking-[-0.018em] text-ink">
                  {{ meta.title }}
                </h1>
                <p v-if="subtitle" class="mt-[6px] text-[12.5px] text-ink4">{{ subtitle }}</p>
              </div>
              <div class="flex flex-shrink-0 items-center gap-2">
                <label v-if="activeGroup === 'tasks' && state.tasks.length > 0" class="flex items-center gap-1.5">
                  <span class="whitespace-nowrap text-[11px] text-ink4">当前 run</span>
                  <select
                    :value="selectedRunId ?? ''"
                    class="h-[29px] max-w-[156px] rounded-r2 border border-line bg-panel px-2 text-[12px] text-ink2 outline-none focus:border-accent"
                    aria-label="当前评测 run"
                    @change="onRunChange"
                  >
                    <option value="" disabled>选择 run</option>
                    <option v-for="run in state.tasks" :key="run.id" :value="run.id">{{ run.id }}</option>
                  </select>
                </label>
                <span
                  v-if="current === 'cost'"
                  class="inline-flex h-6 items-center rounded-[4px] border border-line bg-panel px-[9px] text-[11.5px] text-ink3"
                >
                  本月
                </span>
                <button
                  v-for="action in meta.actions"
                  :key="action.label"
                  type="button"
                  class="flex h-[31px] items-center gap-1.5 rounded-r2 px-3 text-[12.5px] font-medium transition-colors"
                  :class="
                    action.kind === 'primary'
                      ? 'border border-accent bg-accent text-white hover:bg-accent2'
                      : 'border border-line2 bg-panel text-ink2 hover:border-line3 hover:bg-sunk hover:text-ink'
                  "
                  @click="runAction(action.act)"
                >
                  <component :is="actionIcon(action.act)" v-if="actionIcon(action.act)" :size="13" />
                  {{ action.label }}
                </button>
              </div>
            </header>

            <div v-if="state.loading && !state.loaded" class="eval-skeleton" role="status" aria-live="polite">
              <div class="sk-status">
                <b>正在读取评测数据…</b>
                <span>正在加载概览、任务与用例</span>
              </div>
              <div class="sk-eval-hero">
                <span class="skeleton" style="width: 112px; height: 14px"></span>
                <div class="sk-eval-chart">
                  <span v-for="n in 5" :key="n" class="skeleton"></span>
                </div>
              </div>
              <div class="sk-eval-grid">
                <div v-for="n in 2" :key="n" class="sk-eval-card">
                  <span class="skeleton" style="width: 88px; height: 12px"></span>
                  <span class="skeleton" style="width: 72%; height: 9px; margin-top: 13px"></span>
                  <span class="skeleton" style="width: 54%; height: 9px; margin-top: 8px"></span>
                </div>
              </div>
            </div>
            <template v-else>
            <EvalDash
              v-if="current === 'dash'"
              :meta="meta"
              :overview="state.overview"
              :versions="state.versions"
              @go="goDash"
              @open-task="openTask"
            />
            <EvalActivity v-else-if="current === 'activity'" :meta="meta" :activities="state.activities" />
            <EvalTodo v-else-if="current === 'todo'" :meta="meta" :todos="state.todos" @go="go" />
            <EvalTasks
              v-else-if="current === 'tasks'"
              :meta="meta"
              :tasks="state.tasks"
              :focus-task-id="focusTaskId"
              @select-run="selectRun"
              @open-report="openReport"
            />
            <EvalReport v-else-if="current === 'report'" ref="reportRef" :meta="meta" :report="state.report" @go="go" @open-case="openCase" />
            <EvalCase
              v-else-if="current === 'case'"
              ref="caseRef"
              :meta="meta"
              :cases="cases"
              :task-id="selectedRunId"
              @open-trace="emit('openTrace', $event)"
            />
            <EvalConfig
              v-else-if="current === 'config'"
              ref="configRef"
              :meta="meta"
              :config="state.config"
              :index="currentIndex"
              @create-index="createIndexVersion"
            />
            <EvalIndex v-else-if="current === 'index'" ref="indexRef" :meta="meta" :versions="state.indexVersions" />
            <EvalPrompt v-else-if="current === 'prompt'" ref="promptRef" :meta="meta" :prompts="state.prompts" />
            <EvalDataset v-else-if="current === 'dataset'" ref="datasetRef" :meta="meta" :datasets="state.datasets" />
            <EvalDocs v-else-if="current === 'docs'" ref="docsRef" :meta="meta" :docs="state.docs" />
            <EvalCost v-else-if="current === 'cost'" ref="costRef" :meta="meta" :cost="state.cost" />
            <EvalPrice v-else ref="priceRef" :meta="meta" :prices="state.prices" />
            </template>
          </div>
        </div>
      </section>
    </div>

    <Dialog :open="newRunOpen" @update:open="newRunOpen = $event">
      <DialogContent class="w-[min(680px,94vw)] max-w-none gap-0 overflow-hidden rounded-[14px] p-0">
        <div class="flex items-start gap-[10px] border-b border-line px-5 pb-3 pt-4">
          <div>
            <b class="text-[15px] font-semibold text-ink">新建 run</b>
            <p class="mt-1 text-[12.5px] text-ink3">绑定版本后进入队列，配置与索引不可中途修改</p>
          </div>
        </div>
        <div class="px-5 pb-1 pt-3">
          <div class="mb-3">
            <span class="mb-1.5 block text-[12.5px] text-ink3">预设</span>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="preset in presets"
                :key="preset.id"
                type="button"
                class="flex h-7 items-center rounded-r1 border px-[10px] text-[13px]"
                :class="presetId === preset.id ? 'border-ink font-semibold text-ink' : 'border-line text-ink2'"
                @click="presetId = preset.id"
              >
                {{ preset.name }}
              </button>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-x-6">
            <label class="mb-3 block">
              <span class="mb-1.5 block text-[12.5px] text-ink3">配置版本</span>
              <select v-model="form.configLabel" class="h-[33px] w-full rounded-[5px] border border-line2 bg-panel px-2.5 text-[13.5px] text-ink outline-none focus:border-accent">
                <option v-for="row in configs" :key="row.label" :value="row.label">{{ row.label }} · {{ shortDateTime(row.createdAt) }}</option>
              </select>
            </label>
            <label class="mb-3 block">
              <span class="mb-1.5 block text-[12.5px] text-ink3">索引版本</span>
              <select v-model="form.indexLabel" class="h-[33px] w-full rounded-[5px] border border-line2 bg-panel px-2.5 text-[13.5px] text-ink outline-none focus:border-accent">
                <option v-for="row in indexes" :key="row.id" :value="row.label">{{ row.label }} · {{ row.chunkCount.toLocaleString() }} chunks</option>
              </select>
            </label>
            <label class="mb-3 block">
              <span class="mb-1.5 block text-[12.5px] text-ink3">数据集</span>
              <select v-model="form.datasetLabel" class="h-[33px] w-full rounded-[5px] border border-line2 bg-panel px-2.5 text-[13.5px] text-ink outline-none focus:border-accent">
                <option v-for="row in datasets" :key="row.id" :value="row.label">{{ row.label }} · {{ row.caseCount }} 题</option>
              </select>
            </label>
          </div>
          <div class="mt-1 grid grid-cols-[128px_1fr] border-t border-line">
            <div v-for="item in estimateRows" :key="item.label" class="contents">
              <div class="border-b border-[#eff1f5] py-1.5 text-[12px] text-ink4">{{ item.label }}</div>
              <div class="eval-mono border-b border-[#eff1f5] py-1.5 text-[12.5px] text-ink2">{{ item.value }}</div>
            </div>
          </div>
        </div>
        <div class="flex justify-end gap-2 border-t border-line px-5 pb-[14px] pt-3">
          <button type="button" class="flex h-[31px] items-center rounded-r2 border border-line2 bg-panel px-3 text-[12.5px] font-medium text-ink2 hover:bg-sunk" @click="newRunOpen = false">取消</button>
          <button type="button" class="flex h-[31px] items-center rounded-r2 border border-accent bg-accent px-3 text-[12.5px] font-medium text-white hover:bg-accent2" @click="createRun">创建 run</button>
        </div>
      </DialogContent>
    </Dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { Copy, Download, Play, Plus, RefreshCw } from 'lucide-vue-next'
import type { EvalCaseDetail, EvalCaseRow } from '@kore/share-type'
import { createEvalTask, fetchEvalCases } from '@/api/eval'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useToast } from '@/composables/use-toast'
import EvalActivity from './EvalActivity.vue'
import EvalCase from './EvalCase.vue'
import EvalConfig from './EvalConfig.vue'
import EvalCost from './EvalCost.vue'
import EvalDash from './EvalDash.vue'
import EvalDataset from './EvalDataset.vue'
import EvalDocs from './EvalDocs.vue'
import EvalIndex from './EvalIndex.vue'
import EvalPrice from './EvalPrice.vue'
import EvalPrompt from './EvalPrompt.vue'
import EvalReport from './EvalReport.vue'
import EvalTasks from './EvalTasks.vue'
import EvalTodo from './EvalTodo.vue'
import { evalState as state, loadEvalState, refreshReport, refreshTasks } from './eval-store'
import { EVAL_GROUPS, groupOf, pagesOfGroup, type EvalGroupId, type EvalPageId } from './eval-nav'
import { navCount, todoSubtitle } from './eval-header'
import { pageMeta } from './eval-pages'
import { useModuleNav } from '@/modules/module-nav'

const emit = defineEmits<{ openTrace: [detail: EvalCaseDetail] }>()

const toast = useToast()
const { section, go: goPage } = useModuleNav<EvalPageId>('dash')
const current = computed(() => section.value)
const activeGroup = computed(() => groupOf(current.value))
const visiblePages = computed(() => pagesOfGroup(activeGroup.value))
const meta = computed(() => pageMeta(current.value))

const cases = ref<EvalCaseRow[]>([])
const selectedRunId = ref<string | null>(null)
const caseRef = ref<InstanceType<typeof EvalCase> | null>(null)
const promptRef = ref<InstanceType<typeof EvalPrompt> | null>(null)
const indexRef = ref<InstanceType<typeof EvalIndex> | null>(null)
const docsRef = ref<InstanceType<typeof EvalDocs> | null>(null)
const costRef = ref<InstanceType<typeof EvalCost> | null>(null)
const priceRef = ref<InstanceType<typeof EvalPrice> | null>(null)
const reportRef = ref<InstanceType<typeof EvalReport> | null>(null)
const configRef = ref<InstanceType<typeof EvalConfig> | null>(null)
const datasetRef = ref<InstanceType<typeof EvalDataset> | null>(null)
const newRunOpen = ref(false)
const focusTaskId = ref('')
const presetId = ref('')
const form = reactive({ configLabel: '', indexLabel: '', datasetLabel: '' })

const configs = computed(() => {
  const versions = state.config?.versions ?? []
  return versions.length === 0 && state.config?.current ? [state.config.current] : versions
})
const presets = computed(() => state.config?.presets ?? [])
const indexes = computed(() => state.indexVersions)
const datasets = computed(() => state.datasets)
const currentIndexLabel = computed(() => state.indexVersions.find((row) => row.current)?.label ?? '—')
const currentIndex = computed(() => state.indexVersions.find((row) => row.current) ?? null)
const canCreateRun = computed(
  () => configs.value.length > 0 && indexes.value.length > 0 && datasets.value.length > 0
)

const subtitle = computed(() => {
  if (current.value === 'activity') return `全部活动 · ${state.activities.length} 条`
  if (current.value === 'todo') return todoSubtitle(state.todos)
  if (current.value === 'tasks') return `${state.tasks.filter((row) => row.status === 'running').length} 个运行中`
  if (current.value === 'report' && state.report !== null) {
    const row = state.report
    return `run ${row.taskId} · 配置 ${row.configLabel} · 索引 ${row.indexLabel} · 数据集 ${row.datasetLabel}（${row.caseCount} 题）`
  }
  if (current.value === 'case') {
    const failed = cases.value.filter((row) => row.passed === false).length
    return `${state.report?.taskId ?? '—'} · ${cases.value.length} 题 · 失分 ${failed}`
  }
  if (current.value === 'config') {
    const version = state.config?.current
    return version === undefined || version === null
      ? '暂无配置版本'
      : `当前 ${version.label} · 索引 ${currentIndexLabel.value} · 最近保存 ${shortDateTime(version.createdAt)}`
  }
  if (current.value === 'index') {
    const row = state.indexVersions.find((item) => item.current)
    return row === undefined
      ? '暂无索引版本'
      : `当前 ${row.label} · ${row.documentCount} 篇文档 · ${row.chunkCount.toLocaleString()} chunks · ${shortDateTime(row.createdAt)}`
  }
  if (current.value === 'prompt') {
    const first = state.prompts[0]
    return first === undefined ? '暂无模板' : `${state.prompts.length} 个模板 · 当前 ${first.name} ${first.version}`
  }
  if (current.value === 'docs') {
    const docs = state.docs
    return docs === null ? '暂无文档' : `${docs.documents.length} 篇 · ${docs.chunkCount.toLocaleString()} chunks · 索引 ${docs.indexLabel ?? '—'}`
  }
  if (current.value === 'cost' && state.cost !== null) {
    const row = state.cost
    return `本月 ¥${row.monthCostCny.toFixed(2)} · 单题均价 ${row.costPerQuestionCny === null ? '—' : `¥${row.costPerQuestionCny.toFixed(3)}`} · 预测月末 ${row.forecastCny === null ? '—' : `¥${row.forecastCny}`}`
  }
  if (current.value === 'price') return '用于 run 成本预估与对账'
  return undefined
})

/** 页头动作图标：新建 run / 报告导出 / 索引复制与重建 / 文档刷新 / 单价刷新。 */
function actionIcon(act: string | undefined) {
  if (act === 'newRun') return Play
  if (act === 'exportReport' || act === 'exportCost') return Download
  if (act === 'copyIndexParams' || act === 'copyPrompt') return Copy
  if (act === 'rebuildIndex' || act === 'syncDocs' || act === 'syncPrices') return RefreshCw
  if (act === 'importCases') return Plus
  return null
}

const estimateRows = computed(() => {
  const dataset = datasets.value.find((row) => row.label === form.datasetLabel)
  const index = indexes.value.find((row) => row.label === form.indexLabel)
  const perQuestion = state.cost?.costPerQuestionCny ?? null
  const scored = state.tasks.filter((row) => row.p95Seconds !== null)
  const averageP95 =
    scored.length === 0
      ? null
      : scored.reduce((sum, row) => sum + (row.p95Seconds as number), 0) / scored.length
  return [
    {
      label: '历史 p95 均值',
      value: averageP95 === null ? '—' : `${averageP95.toFixed(1)}s`
    },
    {
      label: '本月单题均价',
      value: perQuestion === null ? '—' : `¥${perQuestion.toFixed(3)}`
    },
    {
      label: '题目',
      value:
        dataset === undefined
          ? '—'
          : `${dataset.caseCount} 题（${dataset.label}）· 事实 ${dataset.factCount} / 多跳 ${dataset.multiCount} / 拒答 ${dataset.refusalCount}`
    },
    {
      label: '绑定',
      value:
        index === undefined
          ? '—'
          : `${form.configLabel || '—'} · ${index.label} · ${dataset?.label ?? '—'}`
    }
  ]
})

onMounted(async () => {
  await loadEvalState()
  selectedRunId.value = state.report?.taskId ?? state.tasks[0]?.id ?? null
  await loadCases(selectedRunId.value)
  presetId.value = presets.value[0]?.id ?? ''
  form.configLabel = state.config?.current?.label ?? configs.value[0]?.label ?? ''
  form.indexLabel = indexes.value.find((row) => row.current)?.label ?? indexes.value[0]?.label ?? ''
  form.datasetLabel = datasets.value.find((row) => row.current)?.label ?? datasets.value[0]?.label ?? ''
})

function go(page: EvalPageId) {
  goPage(page)
}

function tabCount(page: EvalPageId): number {
  return navCount(page, state.tasks, cases.value, state.todos)
}

function goGroup(group: EvalGroupId) {
  go(pagesOfGroup(group)[0].id)
}

const RUN_BINDING_LABEL: Record<'config' | 'index' | 'dataset', string> = {
  config: '配置版本',
  index: '索引版本',
  dataset: '数据集'
}

function missingRunBinding(): 'config' | 'index' | 'dataset' | null {
  if (configs.value.length === 0) return 'config'
  if (indexes.value.length === 0) return 'index'
  if (datasets.value.length === 0) return 'dataset'
  return null
}

function guideToRunBinding(): boolean {
  const missing = missingRunBinding()
  if (missing === null) return false
  go(missing)
  toast.push(`先创建${RUN_BINDING_LABEL[missing]}，再创建 run`)
  return true
}

function goDash(page: EvalPageId) {
  if (page === 'tasks' && guideToRunBinding()) return
  go(page)
}

function openNewRun() {
  if (guideToRunBinding()) return
  newRunOpen.value = true
}

/** 配置页的「创建索引版本」与索引页共用同一个真实弹窗，不复制第二套表单。 */
function createIndexVersion() {
  go('index')
  indexRef.value?.openRebuild()
}

function openTask(id: string) {
  go('tasks')
  focusTaskId.value = id
  void selectRun(id)
}

async function loadCases(id: string | null) {
  cases.value = id === null ? [] : ((await fetchEvalCases({ taskId: id })) ?? [])
}

async function selectRun(id: string) {
  selectedRunId.value = id
  await Promise.all([refreshReport(id), loadCases(id)])
}

function onRunChange(event: Event) {
  const id = (event.target as HTMLSelectElement).value
  if (id !== '') void selectRun(id)
}

async function openReport(id: string) {
  await selectRun(id)
  go('report')
}

async function openCase(id: string) {
  go('case')
  // EvalCase 由 v-if 在下一帧才挂载；同一 tick 调 select 会因为 ref 还是 null 而失效。
  await nextTick()
  await caseRef.value?.select(id)
}

async function createRun() {
  if (!canCreateRun.value) {
    newRunOpen.value = false
    guideToRunBinding()
    return
  }
  const result = await createEvalTask({
    configLabel: form.configLabel,
    indexLabel: form.indexLabel,
    datasetLabel: form.datasetLabel,
    presetId: presetId.value
  })
  toast.push(result.ok ? `已创建 ${result.id}` : result.message)
  newRunOpen.value = false
  if (result.ok) {
    await refreshTasks()
    selectedRunId.value = result.id
    await Promise.all([refreshReport(result.id), loadCases(result.id)])
    go('tasks')
  }
}

function runAction(act: string | undefined) {
  if (act === 'newRun') openNewRun()
  else if (act === 'goTasks' || act === 'goReport') go('tasks')
  else if (act === 'goConfig') go('config')
  else if (act === 'goDash') go('dash')
  else if (act === 'savePrompt') void promptRef.value?.save()
  else if (act === 'copyPrompt') void promptRef.value?.copy()
  else if (act === 'copyIndexParams') void indexRef.value?.copyParams()
  else if (act === 'rebuildIndex') indexRef.value?.openRebuild()
  else if (act === 'syncDocs') void docsRef.value?.sync()
  else if (act === 'syncPrices') void priceRef.value?.sync()
  else if (act === 'exportCost') costRef.value?.exportCsv()
  else if (act === 'exportReport') void reportRef.value?.exportMarkdown()
  else if (act === 'saveConfig') void configRef.value?.save()
  else if (act === 'importCases') {
    go('dataset')
    datasetRef.value?.openImport()
  }
}

function shortDateTime(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

defineExpose({ openCase })
</script>

<style scoped>
.eval-shell {
  --eval-sans:
    'Segoe UI Variable Display', 'Segoe UI Variable Text', 'Segoe UI', 'PingFang SC',
    'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
  --eval-mono: 'Cascadia Mono', SFMono-Regular, Consolas, 'Liberation Mono', monospace;
  font-family: var(--eval-sans);
}

.sk-eval-hero {
  padding: 18px 20px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r5);
  background: var(--color-panel);
}

.sk-eval-chart {
  display: flex;
  height: 184px;
  flex-direction: column;
  justify-content: space-between;
  margin-top: 20px;
  padding: 10px 0;
}

.sk-eval-chart .skeleton {
  width: 100%;
  height: 1px;
  border-radius: 0;
  opacity: 0.8;
}

.sk-eval-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(0, 1fr);
  gap: 14px;
  margin-top: 14px;
}

.sk-eval-card {
  min-height: 154px;
  padding: 16px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r4);
  background: var(--color-panel);
}
</style>

<style>
/* 子页面共用同一份等宽字体；作用域限定在评测壳内，不影响其他模块。 */
.eval-shell .eval-mono {
  font-family: var(--eval-mono);
  font-variant-numeric: tabular-nums;
}
</style>
