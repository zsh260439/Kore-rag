<template>
  <div class="grid min-h-[650px] grid-cols-[208px_minmax(0,1fr)_246px] overflow-hidden rounded-r2 border border-line bg-panel">
    <aside class="border-r border-line bg-[#fafbfc] p-2">
      <div class="eval-mono px-[9px] pb-[7px] pt-1 text-[10px] uppercase tracking-[0.14em] text-ink4">Prompt</div>
      <button
        v-for="row in prompts"
        :key="row.key"
        type="button"
        class="block w-full rounded-r2 px-[9px] py-2 text-left text-[13.5px] text-ink2 hover:bg-[#eef1f5]"
        :class="row.key === activeKey ? 'bg-panel font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)]' : ''"
        @click="pick(row.key)"
      >
        {{ row.name }}
        <div class="mt-0.5 text-[11.5px] font-normal text-ink4">{{ row.note }} · {{ row.version }}</div>
      </button>
      <EvalEmpty v-if="prompts.length === 0" :title="meta.emptyTitle" :description="meta.emptyDescription" />
    </aside>

    <div class="flex min-w-0 flex-col">
      <template v-if="active">
        <div class="flex items-center gap-2 border-b border-line px-3 py-[9px]">
          <span class="text-[13px] font-semibold text-ink">{{ active.name }}</span>
          <span class="inline-flex h-5 items-center rounded-[3px] border border-line bg-panel px-[7px] text-[12px] text-ink2">{{ active.version }}</span>
          <span class="flex-1" />
          <span class="text-[12px] text-ink4">{{ body.length }} 字符</span>
          <button type="button" class="flex h-7 items-center gap-1 rounded-[3px] px-2 text-[13px] text-ink2 hover:bg-sunk" @click="focusVariable">
            <Plus :size="13" />变量
          </button>
        </div>
        <div class="flex min-h-0 flex-1 flex-col">
          <textarea
            v-model="body"
            spellcheck="false"
            aria-label="Prompt 正文"
            class="min-h-[250px] w-full flex-1 resize-none border-b border-line bg-panel px-[18px] py-4 text-[13.5px] leading-[1.8] text-ink outline-none"
          />
          <div class="max-h-[260px] overflow-auto bg-[#fafbfc] px-4 pb-4 pt-3">
            <div class="mb-2 flex items-center gap-1.5 text-[11.5px] uppercase tracking-[0.08em] text-ink4">
              注入预览
              <span class="inline-flex h-5 items-center rounded-[3px] border border-line bg-panel px-[7px] text-[11.5px] normal-case tracking-normal text-ink2">变量预览</span>
            </div>
            <div class="whitespace-pre-wrap break-words text-[13px] leading-[1.8] text-ink2">
              <template v-for="(segment, index) in previewSegments" :key="index">
                <mark
                  v-if="segment.kind !== 'text'"
                  class="rounded-[2px] px-0.5"
                  :class="segment.kind === 'missing' ? 'bg-warnbg text-warn-ink' : 'bg-soft text-accent'"
                >{{ segment.text }}</mark>
                <template v-else>{{ segment.text }}</template>
              </template>
            </div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 border-t border-line px-3 py-2 text-[12.5px] text-ink3">
          <template v-for="(item, index) in active.history" :key="item.label">
            <span
              class="inline-flex h-5 items-center rounded-[3px] border px-[7px] text-[12px]"
              :class="index === 0 ? 'border-[rgba(23,107,117,.28)] bg-soft text-accent' : 'border-line bg-panel text-ink2'"
            >
              {{ item.label }}{{ index === 0 ? ' · 当前' : '' }}
              <span class="ml-1 text-ink4">{{ shortDate(item.createdAt) }}</span>
            </span>
            <button v-if="index !== 0" type="button" class="h-7 rounded-[3px] px-1.5 text-[13px] text-ink2 hover:bg-sunk" @click="rollback(item.label)">回退</button>
          </template>
        </div>
      </template>
      <EvalEmpty v-else :title="meta.emptyTitle" :description="meta.emptyDescription" />
    </div>

    <aside class="flex min-h-0 flex-col border-l border-line bg-[#fafbfc] p-2.5">
      <div class="mb-1.5 flex items-center justify-between text-[12px] font-semibold text-ink3">
        <span>变量</span>
        <span class="font-normal">{{ variables.length }}</span>
      </div>
      <div v-for="item in variables" :key="item.key" class="border-b border-line py-[7px]">
        <div class="flex items-center gap-1.5">
          <span class="eval-mono text-[12.5px] text-accent">{{ variableLabel(item.key) }}</span>
          <button type="button" class="ml-auto grid size-[18px] place-items-center rounded-[3px] text-ink4 hover:bg-[#e6e9ef] hover:text-err" :aria-label="`删除变量 ${item.key}`" @click="removeVariable(item.key)">
            <X :size="12" />
          </button>
        </div>
        <input
          :value="item.value"
          :aria-label="`${item.key} 的值`"
          class="mt-1 h-[26px] w-full rounded-[3px] border border-line bg-panel px-1.5 text-[12px] text-ink outline-none focus:border-accent"
          @input="updateVariable(item.key, ($event.target as HTMLInputElement).value)"
        />
      </div>
      <div class="mt-2 flex gap-1.5">
        <input
          id="eval-new-var"
          v-model="newKey"
          placeholder="变量名"
          aria-label="新变量名"
          class="h-[26px] min-w-0 flex-1 rounded-[3px] border border-line bg-panel px-1.5 text-[12px] text-ink outline-none focus:border-accent"
        />
        <button type="button" class="flex h-[26px] items-center rounded-[3px] border border-line2 bg-panel px-2 text-[13px] text-ink2 hover:bg-sunk" @click="addVariable">添加</button>
      </div>
      <div class="mt-auto pt-2.5 text-[11.5px] leading-[1.6] text-ink4">变量值仅用于预览，运行时由检索 / 评测链路注入。点击变量可插入到光标处。</div>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Plus, X } from 'lucide-vue-next'
import type { EvalPromptRow, EvalPromptVariable } from '@kore/share-type'
import { rollbackEvalPrompt, saveEvalPrompt } from '@/api/eval'
import { useToast } from '@/composables/use-toast'
import EvalEmpty from './shared/EvalEmpty.vue'
import type { EvalPageMeta } from './eval-pages'
import { refreshPrompts } from './eval-store'

const props = defineProps<{ meta: EvalPageMeta; prompts: EvalPromptRow[] }>()

const toast = useToast()
const activeKey = ref(props.prompts[0]?.key ?? '')
const body = ref('')
const variables = ref<EvalPromptVariable[]>([])
const newKey = ref('')

const active = computed(() => props.prompts.find((row) => row.key === activeKey.value) ?? null)

watch(
  () => props.prompts,
  (rows) => {
    if (rows.length === 0) return
    if (!rows.some((row) => row.key === activeKey.value)) activeKey.value = rows[0].key
    syncActive()
  },
  { immediate: true }
)

function syncActive() {
  body.value = active.value?.body ?? ''
  variables.value = (active.value?.variables ?? []).map((item) => ({ ...item }))
}

function pick(key: string) {
  activeKey.value = key
  syncActive()
}

/** 注入预览拆成 token 渲染：不拼 HTML，避免 v-html；未赋值变量显示 ∅ 占位。 */
const previewSegments = computed(() => {
  const segments: Array<{ text: string; kind: 'text' | 'value' | 'missing' }> = []
  let cursor = 0
  for (const match of body.value.matchAll(/\{\{(\w+)\}\}/g)) {
    if (match.index > cursor) segments.push({ text: body.value.slice(cursor, match.index), kind: 'text' })
    const found = variables.value.find((item) => item.key === match[1])
    segments.push(
      found === undefined || found.value.trim() === ''
        ? { text: `∅ ${match[1]}`, kind: 'missing' }
        : { text: found.value, kind: 'value' }
    )
    cursor = match.index + match[0].length
  }
  if (cursor < body.value.length) segments.push({ text: body.value.slice(cursor), kind: 'text' })
  return segments
})

function focusVariable() {
  document.getElementById('eval-new-var')?.focus()
}

function variableLabel(key: string): string {
  return `{{${key}}}`
}

function addVariable() {
  const key = newKey.value.trim()
  if (key === '' || variables.value.some((item) => item.key === key)) return
  variables.value = [...variables.value, { key, value: '' }]
  newKey.value = ''
}

function removeVariable(key: string) {
  variables.value = variables.value.filter((item) => item.key !== key)
}

function updateVariable(key: string, value: string) {
  variables.value = variables.value.map((item) => (item.key === key ? { ...item, value } : item))
}

async function rollback(label: string) {
  const result = await rollbackEvalPrompt(activeKey.value, label)
  toast.push(result.ok ? `已回退到 ${label}` : result.message)
  if (result.ok) await refreshPrompts()
}

async function save() {
  if (active.value === null) return
  const result = await saveEvalPrompt(activeKey.value, { body: body.value, variables: variables.value })
  toast.push(result.ok ? `已保存 ${result.version}` : result.message)
  if (result.ok) await refreshPrompts()
}

async function copyBody() {
  if (active.value === null) return
  await navigator.clipboard.writeText(body.value)
  toast.push(`已复制 ${active.value.version}`)
}

defineExpose({ save, copy: copyBody })

function shortDate(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>
