<template>
  <div class="grid h-full grid-cols-[226px_minmax(0,1fr)] overflow-hidden bg-bg">
    <aside class="flex flex-col border-r border-line bg-side px-3 pt-4" aria-label="评测导航">
      <button
        type="button"
        class="mb-4 flex h-8 items-center gap-2 rounded-r2 px-2 text-[13px] text-ink3 transition-colors hover:bg-sunk hover:text-ink"
        @click="emit('exit')"
      >
        <AppIcon name="i-chev" class="size-4 rotate-180" />
        <span>返回对话</span>
      </button>

      <div class="px-2 pb-4">
        <span class="text-[19px] leading-none font-semibold tracking-[-0.02em] text-logo">KoreAI</span>
        <span class="mt-1 block text-[12px] text-ink4">评测台</span>
      </div>

      <nav class="flex flex-col gap-px" aria-label="一级导航">
        <button
          v-for="item in nav"
          :key="item.page"
          type="button"
          class="flex h-9 items-center rounded-r2 px-[9px] text-[13.5px] font-semibold transition-colors"
          :class="item.page === current.page ? 'bg-soft text-ink shadow-sh1' : 'text-ink2 hover:bg-sunk hover:text-ink'"
          :aria-current="item.page === current.page ? 'page' : undefined"
          @click="current = item"
        >
          {{ item.label }}
        </button>
      </nav>
    </aside>

    <main class="min-h-0 min-w-0 overflow-auto px-8 pt-6 pb-14" tabindex="-1">
      <h1 class="text-[24px] leading-[1.25] font-[650] tracking-[-0.018em] text-ink">{{ current.label }}</h1>
      <div class="mt-1.5 text-[12.5px] text-ink4">—</div>
      <div class="px-4 py-14 text-center text-ink4">
        <div class="mx-auto mb-3 grid size-8 place-items-center rounded-full bg-sunk">
          <AppIcon name="i-scale" class="size-4" />
        </div>
        <b class="mb-[5px] block text-[13.5px] font-semibold text-ink2">{{ current.empty }}</b>
        <p class="text-[12.5px]">{{ current.hint }}</p>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from '../ui/AppIcon.vue'

const emit = defineEmits<{ exit: [] }>()

type EvalPage = 'dash' | 'tasks' | 'config' | 'dataset'

const nav: Array<{ page: EvalPage; label: string; empty: string; hint: string }> = [
  { page: 'dash', label: '总览', empty: '暂无评测数据', hint: '完成评测后可查看汇总指标' },
  { page: 'tasks', label: '评测', empty: '暂无评测任务', hint: '配置数据集与评测方案后可开始运行' },
  { page: 'config', label: '配置', empty: '暂无评测配置', hint: '创建评测方案后可管理模型与指标' },
  { page: 'dataset', label: '数据集', empty: '暂无数据集', hint: '导入用例后可用于评测与回放' }
]

const current = ref(nav[0])
</script>