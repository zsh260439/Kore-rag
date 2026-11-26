<template>
  <div class="flex flex-col">
    <div
      class="mb-4 flex items-center gap-[10px] rounded-r1 border border-warn-line bg-warnbg px-3 py-[9px] text-[13px] text-warn-ink"
      role="note"
    >
      <TriangleAlert :size="15" class="flex-shrink-0" />
      <span>{{ meta.emptyDescription }}</span>
    </div>

    <div class="mb-6 grid grid-cols-3 gap-[10px]" aria-label="方案预设">
      <button
        v-for="preset in presets"
        :key="preset.key"
        type="button"
        class="rounded-r2 border border-line bg-panel px-[13px] py-3 text-left transition-colors"
      >
        <div class="flex items-center justify-between gap-2">
          <b class="text-[13.5px] font-semibold text-ink">{{ preset.title }}</b>
          <span class="eval-mono flex h-5 items-center rounded-full bg-sunk px-2 text-[10px] text-ink4">
            {{ preset.tag }}
          </span>
        </div>
        <p class="eval-mono mt-2 text-[12px] text-ink3">{{ preset.meta }}</p>
        <div class="mt-2 flex gap-2">
          <span class="text-[11.5px] text-ink4">{{ preset.metricA }}</span>
          <span class="text-[11.5px] text-ink4">{{ preset.metricB }}</span>
        </div>
      </button>
    </div>

    <div class="grid grid-cols-[minmax(0,1fr)_288px] gap-[30px]">
      <div class="flex flex-col">
        <div class="mb-4 border-t border-line pt-3">
          <button type="button" class="flex items-center gap-2">
            <b class="text-[13px] font-semibold text-ink">评测指标</b>
            <span class="eval-mono text-[12px] text-ink4">0 项</span>
          </button>
          <div class="flex items-center justify-between py-2">
            <span class="text-[13px] text-ink3">尚未登记指标</span>
            <span class="eval-mono text-[12px] text-ink3">—</span>
          </div>
        </div>

        <div class="mb-4 border-t border-line pt-3">
          <button type="button" class="flex items-center gap-2">
            <b class="text-[13px] font-semibold text-ink">模型与参数</b>
            <span class="eval-mono text-[12px] text-ink4">0 项</span>
          </button>
          <div class="flex items-center justify-between py-2">
            <span class="text-[13px] text-ink3">尚未登记模型</span>
            <span class="eval-mono text-[12px] text-ink3">—</span>
          </div>
        </div>
      </div>

      <aside class="h-fit rounded-r4 border border-line bg-panel px-[14px] pt-[13px] pb-[9px]" aria-label="配置版本">
        <div class="mb-3 flex items-baseline justify-between gap-3">
          <h2 class="text-[13px] font-[650] text-ink">配置版本</h2>
          <span class="eval-mono text-[10px] leading-[10px] text-ink4">VERSION</span>
        </div>
        <div class="grid place-items-center gap-1.5 py-10">
          <b class="text-[13px] font-semibold text-ink">{{ meta.emptyTitle }}</b>
          <span class="text-[12.5px] text-ink4">{{ meta.emptyDescription }}</span>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { EvalSectionMeta } from './sections'

defineProps<{ meta: EvalSectionMeta }>()

/** 方案卡片骨架：无后端数据，标题/指标均为占位文案，不携带真实方案。 */
const presets = [
  { key: 'a', title: '—', tag: '默认', meta: '尚未保存方案', metricA: '指标 —', metricB: '模型 —' },
  { key: 'b', title: '—', tag: '默认', meta: '尚未保存方案', metricA: '指标 —', metricB: '模型 —' },
  { key: 'c', title: '—', tag: '默认', meta: '尚未保存方案', metricA: '指标 —', metricB: '模型 —' }
]
</script>

<style scoped>
/* 基准 #kc-root 实测等宽字体栈，继承自外壳 --eval-mono；仅评测域使用。 */
.eval-mono {
  font-family: var(--eval-mono);
}
</style>
