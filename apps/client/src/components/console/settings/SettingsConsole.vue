<template>
  <ModuleShell>
    <div class="setpage mx-auto min-h-0 w-full max-w-[1320px] overflow-auto">
      <header
        class="sethead sticky top-0 z-[6] flex items-end justify-between gap-5 border-b border-line bg-bg px-8 pb-[14px] pt-[22px] max-[840px]:static"
      >
        <div>
          <h1 class="text-[24px] leading-[28.8px] font-[650] tracking-[-0.018em] text-ink">设置</h1>
          <div class="mt-[5px] text-[12.5px] leading-[18.75px] tabular-nums text-ink4">
            {{ headerSub }}
          </div>
        </div>

        <div class="flex h-[31px] flex-wrap items-center justify-end gap-2">
          <div class="flex items-center gap-2">
            <div
              class="flex h-auto items-center gap-[2px] rounded-full bg-sunk p-[3px] shadow-[inset_0_0_0_1px_var(--color-line)]"
              role="group"
              aria-label="参数作用范围"
            >
              <button
                v-for="option in SCOPE_OPTIONS"
                :key="option.id"
                type="button"
                class="h-[25px] rounded-full px-[11px] py-0 text-[12px] leading-[18px] font-medium transition-colors"
                :class="
                  scope === option.id
                    ? 'bg-panel text-ink shadow-[0_1px_2px_rgb(32_42_48_/_0.03),inset_0_0_0_1px_var(--color-line)]'
                    : 'text-ink4 hover:text-ink'
                "
                :aria-pressed="scope === option.id"
                @click="onScopeChange(option.id)"
              >
                {{ option.label }}
              </button>
            </div>
            <select
              v-if="scope === 'kb'"
              v-model="kbId"
              class="h-[29px] max-w-[190px] rounded-r2 border border-line2 bg-panel px-2.5 text-[12px] text-ink2 outline-none focus:border-accent"
              aria-label="选择知识库"
              :disabled="knowledgeBases.length === 0"
              @change="load"
            >
              <option v-if="knowledgeBases.length === 0" value="">
                {{ kbListFailed ? '知识库读取失败' : '暂无知识库' }}
              </option>
              <option v-for="kb in knowledgeBases" :key="kb.id" :value="kb.id">{{ kb.name }}</option>
            </select>
          </div>
          <button
            type="button"
            class="inline-flex h-[31px] items-center gap-1.5 whitespace-nowrap rounded-r2 border border-line2 bg-panel px-3 text-[12.5px] leading-[18.75px] font-medium text-ink2 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="loaded === null"
            @click="resetDraft"
          >
            恢复默认
          </button>
          <button
            type="button"
            class="inline-flex h-[31px] items-center gap-1.5 whitespace-nowrap rounded-r2 border px-3 text-[12.5px] leading-[18.75px] font-medium transition-colors disabled:cursor-not-allowed"
            :class="
              saved || dirty
                ? 'border-accent bg-accent text-panel'
                : 'border-line bg-sunk text-ink4'
            "
            :disabled="!canSave || !dirty || saving"
            @click="save"
          >
            {{ saved ? '已保存' : saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </header>

      <div
        class="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)_280px] items-start gap-8 px-8 pb-16 pt-[18px] max-[840px]:grid-cols-1 max-[840px]:gap-5"
      >
        <div class="min-w-0">
          <div
            v-if="scope === 'kb' && kbListFailed"
            class="mt-3 flex flex-wrap items-center gap-3 rounded-r2 border border-line2 bg-panel px-3.5 py-2.5 text-[12px] text-ink4"
            role="status"
          >
            知识库列表读取失败，单库覆盖暂不可编辑。
            <button
              type="button"
              class="ml-auto h-6 rounded-[5px] px-2.5 text-[12px] font-medium text-accent hover:bg-soft"
              @click="retryKnowledgeBases"
            >
              重新读取
            </button>
            <button
              type="button"
              class="h-6 rounded-[5px] px-2.5 text-[12px] font-medium text-accent hover:bg-soft"
              @click="onScopeChange('global')"
            >
              回到全局
            </button>
          </div>
          <div
            v-else-if="scope === 'kb' && loaded !== null && kbId === ''"
            class="mt-3 flex flex-wrap items-center gap-3 rounded-r2 border border-line2 bg-panel px-3.5 py-2.5 text-[12px] text-ink4"
            role="status"
          >
            还没有知识库，单库覆盖暂不可编辑；先到知识库页创建后再回来。
            <button
              type="button"
              class="ml-auto h-6 rounded-[5px] px-2.5 text-[12px] font-medium text-accent hover:bg-soft"
              @click="onScopeChange('global')"
            >
              回到全局
            </button>
          </div>
          <div
            v-else-if="kbOverride !== null"
            class="mt-3 flex flex-wrap items-center gap-3 rounded-r2 border border-[rgba(23,107,117,0.18)] bg-soft px-3.5 py-2.5 text-[12px] text-ink2"
            role="status"
          >
            <span>
              正在编辑 <b class="font-semibold text-ink">{{ kbOverride.name }}</b> 的覆盖值 ·
              {{
                kbOverride.count === 0
                  ? '尚未覆盖任何项，改动并保存后只对此库生效'
                  : `已覆盖 ${kbOverride.count} / ${RUNTIME_SETTING_FIELDS.length} 项，其余继承全局默认`
              }}
            </span>
            <button
              type="button"
              class="ml-auto h-6 rounded-[5px] px-2.5 text-[12px] font-medium text-accent hover:bg-soft2"
              @click="onScopeChange('global')"
            >
              回到全局
            </button>
          </div>

          <div
            class="sticky top-[calc(var(--sethead-h,96px))] z-[5] flex flex-wrap gap-1 bg-gradient-to-b from-bg to-transparent pb-3.5 pt-1.5 max-[840px]:static"
            role="tablist"
            aria-label="参数分组"
          >
            <button
              v-for="group in RUNTIME_SETTING_GROUPS"
              :key="group.id"
              type="button"
              :data-setting-tab="group.id"
              :data-dirty="dirtyGroups.includes(group.id)"
              class="inline-flex h-[33px] items-center gap-[7px] rounded-r2 border px-3 text-[13px] transition-colors"
              :class="
                activeGroup === group.id
                  ? 'border-line2 bg-panel font-medium text-ink shadow-sh1'
                  : 'border-transparent text-ink3 hover:bg-hover2 hover:text-ink'
              "
              role="tab"
              :aria-selected="activeGroup === group.id"
              @click="activeGroup = group.id"
            >
              <span
                v-if="dirtyGroups.includes(group.id)"
                class="size-[5px] rounded-full bg-accent"
                aria-label="有未保存改动"
              />
              {{ group.label }}
              <span class="text-[10.5px] tabular-nums text-ink4">{{ group.fields.length }}</span>
            </button>
          </div>

          <div
            v-if="loading"
            class="settings-skeleton"
            role="status"
            aria-live="polite"
          >
            <div class="sk-status">
              <b>正在读取配置…</b>
              <span>正在读取真实运行参数</span>
            </div>
            <section class="mt-3.5 overflow-hidden rounded-r4 border border-line bg-panel">
              <div class="bg-[#fcfcfd] px-5 pb-3.5 pt-4">
                <span class="skeleton" style="width: 118px; height: 14px"></span>
                <span class="skeleton" style="width: 72%; height: 9px; margin-top: 14px"></span>
              </div>
              <div class="grid grid-cols-2 max-[980px]:grid-cols-1">
                <div v-for="n in 4" :key="n" class="sk-set-field">
                  <div class="flex items-center justify-between gap-3">
                    <span class="skeleton" style="width: 96px; height: 10px"></span>
                    <span class="skeleton" style="width: 36px; height: 20px"></span>
                  </div>
                  <span class="skeleton" style="display: block; width: 100%; height: 33px; margin-top: 9px"></span>
                  <span class="skeleton" style="width: 52%; height: 8px; margin-top: 9px"></span>
                </div>
              </div>
            </section>
          </div>
          <div
            v-else-if="loaded === null && !(scope === 'kb' && kbId === '')"
            class="rounded-r4 border border-line bg-panel px-5 py-10 text-center"
          >
            <p class="text-[13px] font-medium text-ink">读取失败</p>
            <p class="mt-1 text-[12px] text-ink4">配置端点不可达，未渲染默认值冒充真实配置。</p>
            <button
              type="button"
              class="mt-3 h-[29px] rounded-r2 border border-line2 bg-panel px-3 text-[12.5px] text-ink2 hover:bg-sunk"
              @click="load"
            >
              重新读取
            </button>
          </div>
          <div
            v-else-if="scope === 'kb' && kbId === ''"
            class="rounded-r4 border border-line bg-panel px-5 py-10 text-center text-[12.5px] text-ink4"
          >
            {{ kbListFailed ? '知识库列表读取失败，无法编辑单库覆盖。' : '选择知识库后可编辑该库的覆盖值。' }}
          </div>

          <template v-else-if="loaded !== null && !(scope === 'kb' && kbListFailed)">
            <section
              v-for="group in RUNTIME_SETTING_GROUPS"
              v-show="activeGroup === group.id"
              :key="group.id"
              class="mb-4 mt-3.5 overflow-hidden rounded-r4 border border-line bg-panel shadow-card"
            >
              <div class="bg-[#fcfcfd] px-5 pb-3.5 pt-4">
                <h2 class="flex items-baseline gap-2 text-[14.5px] font-semibold text-ink">
                  {{ group.label }}
                  <code class="font-mono text-[10.5px] font-normal text-ink4">{{ group.code }}</code>
                </h2>
                <p class="mt-1.5 max-w-[76ch] text-[12.5px] leading-[1.62] text-ink3">
                  {{ group.description }}
                </p>
              </div>

              <div class="grid grid-cols-2 max-[980px]:grid-cols-1">
                <SettingField
                  v-for="(field, index) in group.fields"
                  :key="field.key"
                  :field="field"
                  :value="draft[field.key]"
                  :index="index"
                  :odd-last="group.fields.length % 2 === 1 && index === group.fields.length - 1"
                  :overridden="isOverridden(field)"
                  :global-value="loaded.global[field.key]"
                  @update="setDraft"
                  @commit="commitField"
                  @step="stepField"
                  @toggle="toggleField"
                />
              </div>
            </section>

            <div class="pb-0.5 pt-2 text-[11px] leading-[16.5px] tabular-nums text-ink4">
              共 {{ RUNTIME_SETTING_GROUPS.length }} 组 /
              {{ RUNTIME_SETTING_FIELDS.length }} 项参数 · 目标 {{ targetLabel }}
            </div>
            <p class="pt-1 text-[11px] leading-[16.5px] text-ink5">
              另有 6 项不开放编辑：候选倍数与上下限由服务端常量固定（6 / 20 / 120）；回答温度固定 0；
              Agent 候选/证据上限随 Agentic 冻结，尚未实现。
            </p>
          </template>
        </div>

        <SettingsAside
          v-if="loaded !== null"
          :candidate-limit="candidateLimit"
          :budget="contextBudget"
          :top-k="draft['retrieval.workspaceTopK']"
          :index-dirty="indexDirty"
          :changes="changes"
          :target-label="targetLabel"
          @rebuild="emit('rebuild')"
        />
      </div>
    </div>
  </ModuleShell>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  DEFAULT_RUNTIME_SETTINGS,
  RUNTIME_SETTING_FIELDS,
  RUNTIME_SETTING_GROUPS,
  candidateLimitOf,
  contextBudgetOf,
  type KnowledgeBaseSummary,
  type RuntimeSettingField,
  type RuntimeSettingsScope,
  type RuntimeSettingsState,
  type RuntimeSettingsValues,
} from '@kore/share-type'
import ModuleShell from '../ModuleShell.vue'
import SettingField from './SettingField.vue'
import SettingsAside from './SettingsAside.vue'
import { fetchKnowledgeBases } from '@/api/knowledge'
import { fetchSettings, saveSettings } from '@/api/settings'
import { useToast } from '@/composables/use-toast'

const emit = defineEmits<{ rebuild: [] }>()
import {
  SCOPE_OPTIONS,
  clampDraftValue,
  diffSettings,
  dirtyGroups as dirtyGroupsOf,
  fromSettingsDraft,
  isNumericField,
  overrideCountOf,
  scopeLabelOf,
  toSettingsDraft,
  type SettingsDraft,
} from './settings-model'

const { push } = useToast()

const scope = ref<RuntimeSettingsScope>('global')
const kbId = ref('')
const knowledgeBases = ref<KnowledgeBaseSummary[]>([])
const kbListFailed = ref(false)
const loaded = ref<RuntimeSettingsState | null>(null)
const draft = ref<SettingsDraft>(toSettingsDraft(DEFAULT_RUNTIME_SETTINGS))
const loading = ref(true)
const saving = ref(false)
const saved = ref(false)
const activeGroup = ref(RUNTIME_SETTING_GROUPS[0].id)

const savedValues = computed<RuntimeSettingsValues>(
  () => loaded.value?.values ?? DEFAULT_RUNTIME_SETTINGS,
)
const draftValues = computed<RuntimeSettingsValues>(() => fromSettingsDraft(draft.value))
const changes = computed(() => diffSettings(savedValues.value, draftValues.value))
const dirty = computed(() => changes.value.length > 0)
const dirtyGroups = computed(() => dirtyGroupsOf(savedValues.value, draftValues.value))
/**
 * CFG-06：只有切块/解析字段变化才需重建；检索权重与模型地址不影响索引。
 * 字段清单与 Demo 的 chunkDirty 一致（目标分块/最大分块/最小分块/重叠长度/解析器/扫描件 OCR），
 * 恰好是 chunking 组全部 6 项。
 */
const indexDirty = computed(() => changes.value.some((change) => change.group === 'chunking'))
const candidateLimit = computed(() => candidateLimitOf(draftValues.value))
const contextBudget = computed(() => contextBudgetOf(draftValues.value))
const currentKbName = computed(
  () => knowledgeBases.value.find((kb) => kb.id === kbId.value)?.name ?? '未选择知识库',
)
/** 单库横幅只在「已选库且读到配置」时出现，计数与名称一起从真实 state 算。 */
const kbOverride = computed(() => {
  const state = loaded.value
  if (state === null || scope.value !== 'kb' || kbId.value === '') return null
  return { name: currentKbName.value, count: overrideCountOf(state) }
})
const targetLabel = computed(() => (scope.value === 'global' ? '全局默认' : currentKbName.value))
const canSave = computed(() => scope.value === 'global' || kbId.value !== '')
const headerSub = computed(() => {
  if (scope.value === 'kb' && kbListFailed.value) return '单库覆盖 · 知识库列表读取失败'
  if (scope.value === 'kb' && kbId.value === '') return '单库覆盖 · 暂无知识库'
  if (loaded.value === null) return '配置端点不可达'
  const stamp =
    loaded.value.updatedAt === null ? '尚未发布' : formatStamp(loaded.value.updatedAt)
  return `${scopeLabelOf(scope.value)} · 版本 v${loaded.value.version} · 最近更新 ${stamp}`
})

function formatStamp(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function load() {
  if (scope.value === 'kb' && kbId.value === '') {
    loading.value = false
    return
  }
  loading.value = true
  saved.value = false
  const state = await fetchSettings(scope.value === 'global' ? null : kbId.value)
  loading.value = false
  loaded.value = state
  if (state === null) return
  draft.value = toSettingsDraft(state.values)
}

async function loadKnowledgeBases() {
  const result = await fetchKnowledgeBases()
  kbListFailed.value = !result.ok
  knowledgeBases.value = result.knowledgeBases
  kbId.value = result.knowledgeBases[0]?.id ?? ''
}

async function retryKnowledgeBases() {
  await loadKnowledgeBases()
  if (scope.value === 'kb' && kbId.value !== '') await load()
}

async function onScopeChange(value: RuntimeSettingsScope) {
  scope.value = value
  if (scope.value === 'kb' && kbId.value === '') await loadKnowledgeBases()
  await load()
}

function setDraft(field: RuntimeSettingField, raw: string) {
  saved.value = false
  draft.value = { ...draft.value, [field.key]: raw }
}

function commitField(field: RuntimeSettingField, raw: string) {
  const value = isNumericField(field) ? clampDraftValue(field, raw) : raw.trim()
  draft.value = { ...draft.value, [field.key]: value }
}

function stepField(field: RuntimeSettingField, direction: 1 | -1) {
  saved.value = false
  const current = Number(draft.value[field.key])
  const base = Number.isFinite(current) ? current : Number(field.defaultValue)
  commitField(field, String(base + direction * (field.step ?? 1)))
}

function toggleField(field: RuntimeSettingField) {
  saved.value = false
  draft.value = { ...draft.value, [field.key]: !draft.value[field.key] }
}

function resetDraft() {
  if (loaded.value === null) return
  saved.value = false
  draft.value = toSettingsDraft(DEFAULT_RUNTIME_SETTINGS)
}

function isOverridden(field: RuntimeSettingField): boolean {
  const state = loaded.value
  if (state === null || scope.value !== 'kb' || state.override === null) return false
  return field.key in state.override
}

async function save() {
  saving.value = true
  const result = await saveSettings(scope.value === 'global' ? null : kbId.value, draftValues.value)
  saving.value = false
  if (!result.ok) {
    push(`保存失败：${result.message}`)
    return
  }
  loaded.value = result
  draft.value = toSettingsDraft(result.values)
  saved.value = true
}

watch(saved, (value) => {
  if (!value) return
  setTimeout(() => {
    saved.value = false
  }, 1400)
})

onMounted(async () => {
  await Promise.all([loadKnowledgeBases(), load()])
})
</script>

<style scoped>
/* 分组标签吸顶偏移：变量挂在页面容器上，头部与标签是兄弟节点，挂在 .sethead 上不会继承。 */
.setpage {
  --sethead-h: 96px;
}

.sk-set-field {
  padding: 14px 20px 15px;
  border-top: 1px solid var(--color-line);
}

.sk-set-field:nth-child(odd) {
  border-right: 1px solid var(--color-line);
}

@media (max-width: 980px) {
  .sk-set-field:nth-child(odd) {
    border-right: 0;
  }
}

@media (max-width: 840px) {
  .setpage {
    --sethead-h: 0px;
  }
}
</style>
