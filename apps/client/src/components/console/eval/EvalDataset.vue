<template>
  <div class="mt-6 grid grid-cols-[minmax(0,1.62fr)_minmax(300px,0.9fr)] gap-[30px]">
    <section class="rounded-r4 border border-line bg-panel px-[14px] pt-[13px] pb-[9px]" aria-label="数据集版本">
      <div class="overflow-auto">
        <table class="w-full">
          <thead>
            <tr class="eval-mono text-[10px] leading-4 text-ink4">
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-left font-medium">版本</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-left font-medium">名称</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-right font-medium">题数</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-left font-medium">类型分布</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-left font-medium">更新时间</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colspan="5" class="px-3 py-10 text-center">
                <div class="grid place-items-center gap-1.5">
                  <b class="text-[13px] font-semibold text-ink">{{ meta.emptyTitle }}</b>
                  <span class="text-[12.5px] text-ink4">{{ meta.emptyDescription }}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="flex items-center justify-between px-3 pt-[9px] text-[12.5px] text-ink4">
        <span>共 0 个版本</span>
        <span>语料尚未登记</span>
      </div>
    </section>

    <aside class="h-fit rounded-r4 border border-line bg-panel px-[14px] pt-[13px] pb-[9px]" aria-label="数据集信息">
      <div class="mb-3 flex items-baseline justify-between gap-3">
        <h2 class="text-[13px] font-[650] text-ink">当前数据集</h2>
        <span class="eval-mono text-[10px] leading-[10px] text-ink4">v—</span>
      </div>
      <div class="grid grid-cols-[128px_1fr]" aria-label="数据集元信息">
        <div class="eval-mono border-b border-line py-[7px] text-[11px] text-ink4">来源</div>
        <div class="border-b border-line py-[7px] text-[13px] text-ink2">—</div>
        <div class="eval-mono border-b border-line py-[7px] text-[11px] text-ink4">gold facts</div>
        <div class="border-b border-line py-[7px] text-[13px] text-ink2">—</div>
        <div class="eval-mono py-[7px] text-[11px] text-ink4">判分方式</div>
        <div class="py-[7px] text-[13px] text-ink2">—</div>
      </div>
    </aside>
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
