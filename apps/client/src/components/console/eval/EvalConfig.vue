<template>
  <div class="flex flex-col">
    <div
      v-if="dirtyIndex"
      class="mb-4 flex items-center gap-[10px] rounded-r1 border border-warn-line bg-warnbg px-3 py-[9px] text-[13px] text-warn-ink"
      role="note"
    >
      <TriangleAlert :size="14" class="flex-none" />
      <span>索引参数已变更（chunk {{ baseChunk }}→{{ draft.chunk }}，overlap {{ baseOverlap }}→{{ draft.overlap }}），当前索引 {{ currentIndex }} 与之不匹配。</span>
      <span class="flex-1" />
      <button type="button" class="flex h-7 flex-none items-center rounded-r1 border border-[rgba(154,100,0,.3)] bg-transparent px-2.5 text-[13px] text-warn-ink hover:bg-[rgba(154,100,0,.08)]" @click="createIndex">创建索引版本</button>
    </div>
    <div
      v-else-if="dirtyConfig"
      class="mb-4 flex items-center gap-[10px] rounded-r1 border border-line bg-[#fafbfc] px-3 py-[9px] text-[13px] text-ink2"
      role="note"
    >
      <Pencil :size="14" class="flex-none" />
      <span>配置有未保存改动，保存后生成 {{ nextLabel }}。</span>
      <span class="flex-1" />
      <button type="button" class="flex h-7 flex-none items-center rounded-r1 border border-line2 bg-panel px-2.5 text-[13px] text-ink2 hover:bg-sunk" @click="save">保存</button>
    </div>

    <div class="mb-6 grid grid-cols-3 gap-[10px]" aria-label="方案预设">
      <button
        v-for="preset in presets"
        :key="preset.id"
        type="button"
        class="relative rounded-r2 border bg-panel px-[13px] py-3 text-left transition hover:-translate-y-px hover:border-line2 hover:shadow-[0_4px_12px_-8px_rgba(20,22,26,.22)]"
        :class="presetId === preset.id ? 'border-accent shadow-[inset_0_0_0_1px_var(--color-accent)]' : 'border-line'"
        @click="applyPreset(preset.id)"
      >
        <div class="flex items-center justify-between gap-2">
          <b class="text-[13.5px] font-semibold text-ink">{{ preset.name }}</b>
          <span v-if="presetId === preset.id" class="inline-flex h-5 items-center rounded-[3px] border border-[rgba(23,107,117,.28)] bg-soft px-[7px] text-[12px] text-accent">当前</span>
          <span v-else class="inline-flex h-5 items-center rounded-[3px] border border-line bg-panel px-[7px] text-[12px] text-ink2">{{ preset.note }}</span>
        </div>
        <div class="eval-mono mt-1.5 truncate text-[12px] text-ink3">{{ preset.model }} · {{ preset.temperature }} · {{ preset.maxTokens }}</div>
        <div class="mt-[7px] flex gap-2 text-[11.5px] text-ink4">
          <span class="rounded-[3px] bg-[#f2f4f8] px-1 py-px">judge {{ preset.judge }}</span>
          <span class="rounded-[3px] bg-[#f2f4f8] px-1 py-px">{{ preset.lastUsedAt === null ? '—' : shortDate(preset.lastUsedAt) }}</span>
        </div>
      </button>
    </div>

    <div class="grid grid-cols-[minmax(0,1fr)_288px] gap-[30px]">
      <div>
        <div v-for="group in GROUPS" :key="group.id" class="mb-4 border-t border-line pt-3">
          <button type="button" class="flex w-full items-center gap-2 pb-1.5 text-left" @click="toggleFold(group.id)">
            <b class="text-[13px] font-semibold text-ink">{{ group.label }}</b>
            <span class="eval-mono ml-1.5 text-[12px] text-ink4">{{ group.fields.length }} 项</span>
            <ChevronDown :size="13" class="ml-auto text-ink4 transition-transform" :class="folded.includes(group.id) ? '-rotate-90' : ''" />
          </button>
          <div v-show="!folded.includes(group.id)">
            <div v-for="field in group.fields" :key="field.key" class="group/row flex h-9 items-center gap-[10px] border-b border-[#eff1f5] px-px last:border-b-0">
              <div class="flex min-w-0 flex-1 items-center gap-[7px] text-[13.5px] text-ink2">{{ field.label }}</div>
              <div class="flex items-center gap-1.5 text-[13.5px]">
                <button
                  v-if="field.type === 'bool'"
                  type="button"
                  class="relative h-[19px] w-[34px] rounded-full transition-colors"
                  :class="valueOf(group.id, field.key) ? 'bg-accent' : 'bg-[#d8dbe1]'"
                  :aria-label="field.label"
                  :aria-pressed="Boolean(valueOf(group.id, field.key))"
                  @click="toggleField(group.id, field.key)"
                >
                  <i class="absolute left-0.5 top-0.5 size-[15px] rounded-full bg-white transition-transform" :class="valueOf(group.id, field.key) ? 'translate-x-[15px]' : ''" />
                </button>
                <template v-else>
                  <input
                    v-if="editing === keyOf(group.id, field.key)"
                    v-model="editingValue"
                    class="h-[26px] w-[120px] rounded-[3px] border border-accent bg-panel px-1.5 text-[13px] text-ink outline-none"
                    @keydown.enter="commitEdit(group.id, field.key)"
                    @keydown.esc="editing = ''"
                    @blur="commitEdit(group.id, field.key)"
                  />
                  <button
                    v-else
                    type="button"
                    class="eval-mono rounded-[3px] border border-dashed border-transparent px-1 py-px text-[13px] text-ink group-hover/row:border-line2 group-hover/row:bg-[#fafbfc]"
                    @click="startEdit(group.id, field.key)"
                  >
                    {{ displayOf(group.id, field.key) }}
                  </button>
                  <span v-if="field.unit" class="text-[12px] text-ink4">{{ field.unit }}</span>
                  <button
                    type="button"
                    class="grid size-[22px] place-items-center rounded-[3px] text-ink4 opacity-0 hover:bg-[#eef1f5] hover:text-ink group-hover/row:opacity-100"
                    :aria-label="`编辑 ${field.label}`"
                    @click="startEdit(group.id, field.key)"
                  >
                    <Pencil :size="13" />
                  </button>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>

      <aside class="h-fit">
        <div class="mb-2 flex items-baseline justify-between gap-3">
          <h2 class="text-[13.5px] font-semibold text-ink">版本</h2>
          <span class="eval-mono text-[10px] text-ink4">上限 10</span>
        </div>
        <div class="flex flex-col">
          <div
            v-for="version in versions"
            :key="version.id"
            class="group/ver relative flex gap-[10px] border-b border-line py-[9px]"
          >
            <span class="mt-1.5 size-[7px] flex-none rounded-full border" :class="version.current ? 'border-accent bg-accent' : 'border-line2 bg-panel'" />
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 text-[13px]">
                <b class="eval-mono font-semibold text-ink">{{ version.label }}</b>
                <span v-if="version.current" class="inline-flex h-5 items-center rounded-[3px] border border-[rgba(23,107,117,.28)] bg-soft px-[7px] text-[12px] text-accent">当前</span>
              </div>
              <div class="mt-0.5 text-[12px] text-ink4">{{ shortDateTime(version.createdAt) }} · {{ version.createdBy }} · {{ version.note }}</div>
            </div>
            <button
              v-if="!version.current"
              type="button"
              class="h-[22px] flex-none rounded-[3px] px-1.5 text-[12.5px] text-ink3 opacity-0 hover:bg-[#eef1f5] hover:text-ink group-hover/ver:opacity-100"
              @click="rollback(version.label)"
            >
              回退
            </button>
          </div>
          <EvalEmpty v-if="versions.length === 0" :title="meta.emptyTitle" :description="meta.emptyDescription" />
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ChevronDown, Pencil, TriangleAlert } from 'lucide-vue-next'
import {
  evalConfigFields,
  type EvalConfigParams,
  type EvalConfigState,
  type EvalIndexVersionRow
} from '@kore/share-type'
import { rollbackEvalConfig, saveEvalConfig } from '@/api/eval'
import { useToast } from '@/composables/use-toast'
import EvalEmpty from './shared/EvalEmpty.vue'
import type { EvalPageMeta } from './eval-pages'
import { refreshConfig, refreshTasks } from './eval-store'

const props = defineProps<{
  meta: EvalPageMeta
  config: EvalConfigState | null
  index: EvalIndexVersionRow | null
}>()
const emit = defineEmits<{ createIndex: []; go: [page: 'tasks'] }>()

const toast = useToast()
const GROUPS = evalConfigFields()
const folded = ref<string[]>([])
const presetId = ref(props.config?.presets[0]?.id ?? '')
const draft = reactive<EvalConfigParams>({ ...(props.config?.params ?? {}) })
const editing = ref('')
const editingValue = ref('')

watch(
  () => props.config,
  (value) => {
    if (value === null) return
    Object.assign(draft, value.params)
    presetId.value = value.presets[0]?.id ?? ''
  },
  { immediate: true }
)

const versions = computed(() => props.config?.versions ?? [])
const presets = computed(() => props.config?.presets ?? [])
const currentIndex = computed(() => props.index?.label ?? '—')
const baseChunk = computed(() => props.index?.chunkSize ?? '—')
const baseOverlap = computed(() => props.index?.overlap ?? '—')
const nextLabel = computed(() => {
  const label = props.config?.current?.label ?? 'v0'
  return `v${Number(label.slice(1)) + 1}`
})

/** dirty 判定：草稿与当前版本参数逐键比较。 */
const dirtyConfig = computed(() => {
  const base = props.config?.params ?? {}
  return Object.keys({ ...base, ...draft }).some((key) => base[key] !== draft[key])
})

/** 索引字段与「当前索引版本」比对：草稿来自配置参数，基准来自真实索引快照。 */
const dirtyIndex = computed(() => {
  const index = props.index
  if (index === null) return false
  return (
    draft.chunk !== index.chunkSize ||
    draft.overlap !== index.overlap ||
    draft.embedding !== index.embedding ||
    draft.dim !== index.dimensions ||
    draft.splitter !== index.splitter
  )
})

function keyOf(group: string, key: string): string {
  return `${group}.${key}`
}

function valueOf(_group: string, key: string): string | number | boolean | undefined {
  return draft[key]
}

function displayOf(_group: string, key: string): string {
  const value = draft[key]
  return value === undefined ? '—' : String(value)
}

function startEdit(group: string, key: string) {
  editing.value = keyOf(group, key)
  editingValue.value = String(draft[key] ?? '')
}

function commitEdit(_group: string, key: string) {
  const before = draft[key]
  draft[key] = typeof before === 'number' ? Number(editingValue.value) || 0 : editingValue.value.trim()
  editing.value = ''
}

function toggleField(_group: string, key: string) {
  draft[key] = !draft[key]
}

function toggleFold(id: string) {
  folded.value = folded.value.includes(id) ? folded.value.filter((item) => item !== id) : [...folded.value, id]
}

function applyPreset(id: string) {
  const preset = presets.value.find((row) => row.id === id)
  if (preset === undefined) return
  presetId.value = id
  draft.model = preset.model
  draft.judge = preset.judge
  draft.temperature = preset.temperature
  draft.maxTokens = preset.maxTokens
}

async function save() {
  const result = await saveEvalConfig({ ...draft })
  toast.push(result.ok ? `已保存 ${result.label}` : result.message)
  if (result.ok) await refreshConfig()
}

async function rollback(label: string) {
  const result = await rollbackEvalConfig(label)
  toast.push(result.ok ? `已回退到 ${label}` : result.message)
  if (result.ok) {
    await refreshConfig()
    await refreshTasks()
  }
}

function createIndex() {
  emit('createIndex')
}

function shortDate(iso: string): string {
  const date = new Date(iso)
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function shortDateTime(iso: string): string {
  const date = new Date(iso)
  return `${shortDate(iso)} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

defineExpose({ dirtyConfig, save })
</script>
