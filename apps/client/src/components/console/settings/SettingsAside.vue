<template>
  <aside
    class="sticky top-[96px] flex min-w-0 flex-col gap-3 max-[840px]:static"
    aria-label="参数联动预览"
  >
    <div class="rounded-r4 border border-line bg-panel px-[15px] py-3.5">
      <div class="mb-2 flex items-baseline gap-1.5 text-[12.5px] font-semibold text-ink">
        联动预览
        <span class="ml-auto font-mono text-[10px] font-normal text-ink4">随输入重算</span>
      </div>
      <div class="row">
        <span>单次召回候选</span>
        <b>{{ candidateLimit }} 条</b>
      </div>
      <div class="row">
        <span>送入上下文</span>
        <b>
          {{ (budget.chars / 1000).toFixed(1) }}k 字 ≈
          {{ (budget.estimatedTokens / 1000).toFixed(1) }}k tok（估算）
        </b>
      </div>
      <div class="row">
        <span>片段 / 候选</span>
        <b>{{ topK }} / {{ candidateLimit }}</b>
      </div>
      <div class="row last">
        <span>索引参数</span>
        <b :class="indexDirty ? 'text-warn' : ''">{{ indexDirty ? '已改 · 需重建' : '未改动' }}</b>
      </div>
      <!-- 切块参数改动后必须重建才生效；重建按知识库粒度执行，这里只负责把用户带到入口 -->
      <button
        type="button"
        class="mt-2 w-full rounded-r2 border border-line bg-sunk px-3 py-1.5 text-[11.5px] text-ink2 transition-opacity hover:opacity-80"
        data-action="rebuild-index"
        @click="emit('rebuild')"
      >
        去重建索引
      </button>
    </div>

    <div class="rounded-r4 border border-line bg-panel px-[15px] py-3.5">
      <div class="mb-2 flex items-baseline gap-1.5 text-[12.5px] font-semibold text-ink">
        本次改动
        <span class="ml-auto font-mono text-[10px] font-normal text-ink4">
          {{ changes.length }} 项
        </span>
      </div>
      <div v-if="changes.length === 0" class="py-0.5 text-[11px] text-ink4">还没有改动</div>
      <div v-else class="flex flex-col gap-[5px] text-[11px]">
        <div
          v-for="change in changes.slice(0, 5)"
          :key="change.key"
          :data-change-key="change.key"
          class="flex min-w-0 items-baseline gap-1.5 text-ink3"
        >
          <span class="min-w-0 flex-1 truncate">{{ change.label }}</span>
          <span class="flex-none font-mono text-ink4 line-through">
            {{ formatSettingValue(change.before) }}
          </span>
          <span class="flex-none font-mono text-accent">
            {{ formatSettingValue(change.after) }}
          </span>
        </div>
        <div v-if="changes.length > 5" class="py-0.5 text-[11px] text-ink4">
          还有 {{ changes.length - 5 }} 项未列出
        </div>
      </div>
    </div>

    <div class="rounded-r4 border border-line bg-panel px-[15px] py-3.5">
      <div class="mb-2 text-[12.5px] font-semibold text-ink">生效范围</div>
      <div class="row">
        <span>作用域</span>
        <b>{{ targetLabel }}</b>
      </div>
      <div class="row">
        <span>参数总数</span>
        <b>{{ RUNTIME_SETTING_FIELDS.length }} 项</b>
      </div>
      <div class="row last">
        <span>索引类</span>
        <b>{{ indexFieldCount }} 项 · 改动后需重建</b>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { RUNTIME_SETTING_FIELDS } from '@kore/share-type'
import { formatSettingValue, type SettingChange } from './settings-model'

const indexFieldCount = RUNTIME_SETTING_FIELDS.filter((field) => field.group === 'chunking').length

const emit = defineEmits<{ rebuild: [] }>()

defineProps<{
  candidateLimit: number
  budget: { chars: number; estimatedTokens: number }
  topK: string | boolean
  indexDirty: boolean
  changes: SettingChange[]
  targetLabel: string
}>()
</script>

<style scoped>
.row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  border-bottom: 1px dotted var(--color-line);
  padding: 5px 0;
  font-size: 11.5px;
  color: var(--color-ink4);
}

.row.last {
  border-bottom: 0;
}

.row b {
  white-space: nowrap;
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--color-ink);
}
</style>
