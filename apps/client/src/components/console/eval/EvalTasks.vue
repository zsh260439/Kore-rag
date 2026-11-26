<template>
  <div class="flex flex-col">
    <div class="mb-[10px] flex items-center gap-[6px]" aria-label="状态筛选">
      <button
        v-for="chip in meta.chips ?? []"
        :key="chip"
        type="button"
        class="h-7 rounded-r1 border px-[10px] text-[13px] transition-colors"
        :class="
          activeChip === chip
            ? 'border-ink font-semibold text-ink'
            : 'border-line text-ink2 hover:border-line2 hover:text-ink'
        "
        @click="activeChip = chip"
      >
        {{ chip }}
      </button>
    </div>

    <div class="rounded-r4 border border-line bg-panel">
      <div class="overflow-auto">
        <table class="w-full">
          <thead>
            <tr class="eval-mono text-[10px] leading-4 text-ink4">
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-left font-medium">Run</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-left font-medium">配置</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-left font-medium">索引</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-left font-medium">数据集</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-left font-medium">状态</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-left font-medium">进度</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-right font-medium">通过率</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-right font-medium">p95</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-right font-medium">成本</th>
              <th class="h-[34px] border-b border-line bg-sunk px-3 text-right font-medium">开始</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colspan="10" class="px-3 py-10 text-center">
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
        <span>共 0 个任务</span>
        <span>通过率按最近一次有效运行统计</span>
      </div>
    </div>

    <section class="mb-[26px] mt-[30px] pt-4" aria-label="可用模型">
      <div class="mb-3 flex items-baseline justify-between gap-3">
        <h2 class="text-[13px] font-[650] text-ink">可用模型</h2>
        <span class="eval-mono text-[10px] leading-[10px] text-ink4">MODEL</span>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div class="rounded-r2 border border-dashed border-line bg-panel px-[14px] py-3">
          <div class="flex items-center gap-2">
            <b class="text-[13px] font-semibold text-ink">—</b>
            <span class="eval-mono text-[12px] text-ink4">未配置模型</span>
          </div>
          <p class="mt-2 text-[11.5px] text-ink4">{{ meta.emptyDescription }}</p>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { EvalSectionMeta } from './sections'

defineProps<{ meta: EvalSectionMeta }>()

const activeChip = ref('全部')
</script>

<style scoped>
/* 基准 #kc-root 实测等宽字体栈，继承自外壳 --eval-mono；仅评测域使用。 */
.eval-mono {
  font-family: var(--eval-mono);
}
</style>
