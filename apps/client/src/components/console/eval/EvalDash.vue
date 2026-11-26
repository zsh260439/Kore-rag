<template>
  <div class="flex flex-col">
    <section class="rounded-r5 border border-line bg-panel px-5 pt-[18px] pb-3" aria-label="评测趋势">
      <div class="flex items-start justify-between gap-4">
        <div class="min-w-0">
          <h2 class="text-[15px] leading-5 font-semibold text-ink">评测趋势</h2>
        </div>
        <div class="flex items-baseline gap-2">
          <b class="text-[27px] leading-[27px] font-[650] text-ink">—</b>
          <em class="eval-mono text-[10.5px] not-italic leading-3 text-ink4">近 30 天</em>
        </div>
      </div>

      <div class="mb-[30px] mt-[22px] mx-[28px] grid h-[232px] place-items-center" aria-label="趋势图">
        <div class="grid place-items-center gap-1.5">
          <b class="text-[13px] font-semibold text-ink">{{ meta.emptyTitle }}</b>
          <span class="text-[12.5px] text-ink4">{{ meta.emptyDescription }}</span>
        </div>
      </div>

      <div class="flex items-center gap-[14px] border-t border-line pt-[11px] text-[11px] text-ink4">
        <span>通过率</span>
        <span>平均得分</span>
        <span>成本</span>
        <span class="ml-auto text-[12px] text-accent">查看报告</span>
      </div>
    </section>

    <div class="mt-[14px] grid grid-cols-[1.32fr_1fr] gap-[14px]" aria-label="概览双栏">
      <section class="rounded-r4 border border-line bg-panel px-[14px] pt-[13px] pb-[9px]" aria-label="最近任务">
        <div class="mb-3 flex items-baseline justify-between gap-3">
          <h2 class="text-[13px] font-[650] text-ink">最近任务</h2>
          <span class="eval-mono text-[10px] leading-[10px] text-ink4">RUN</span>
        </div>
        <div class="grid place-items-center py-10 text-[12.5px] text-ink4">{{ meta.emptyDescription }}</div>
      </section>

      <aside class="rounded-r4 border border-line bg-panel px-[14px] pt-[13px] pb-[9px]" aria-label="成本与用量">
        <div class="mb-3 flex items-baseline justify-between gap-3">
          <h2 class="text-[13px] font-[650] text-ink">成本与用量</h2>
          <span class="eval-mono text-[10px] leading-[10px] text-ink4">COST</span>
        </div>
        <div class="grid place-items-center py-10 text-[12.5px] text-ink4">{{ meta.emptyDescription }}</div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { EvalSectionMeta } from './sections'

defineProps<{ meta: EvalSectionMeta }>()
</script>

<style scoped>
/* 基准 #kc-root 实测等宽字体栈，继承自外壳 --eval-mono；仅评测域使用。 */
.eval-mono {
  font-family: var(--eval-mono);
}
</style>
