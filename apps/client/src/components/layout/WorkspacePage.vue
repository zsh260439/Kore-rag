<template>
  <main class="flex min-w-0 flex-col">
    <section class="mx-auto w-full max-w-[1240px] flex-1 overflow-auto px-8 pt-6 pb-14">
      <div class="mb-5 flex items-end justify-between gap-5">
        <div>
          <h1 class="text-[24px] leading-[1.25] font-[650] tracking-[-0.018em] text-ink">{{ page.title }}</h1>
          <div class="mt-1.5 text-[12.5px] text-ink4">—</div>
        </div>
      </div>

      <div class="px-4 py-14 text-center text-ink4">
        <div class="mx-auto mb-3 grid size-8 place-items-center rounded-full bg-sunk">
          <AppIcon :name="page.icon" class="size-4" />
        </div>
        <b class="mb-[5px] block text-[13.5px] font-semibold text-ink2">{{ page.empty }}</b>
        <p class="text-[12.5px]">{{ page.hint }}</p>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '../ui/AppIcon.vue'

const props = defineProps<{ view: 'kb' | 'trace' | 'set' }>()

const pages = {
  kb: {
    title: '知识库',
    icon: 'i-db',
    empty: '暂无知识库',
    hint: '创建知识库后可上传文档并建立索引'
  },
  trace: {
    title: '链路追踪',
    icon: 'i-act',
    empty: '暂无运行记录',
    hint: '完成一次问答后可查看链路与证据'
  },
  set: {
    title: '设置',
    icon: 'i-gear',
    empty: '暂无可配置项',
    hint: '接入真实配置后可在此管理模型与检索参数'
  }
} as const

const page = computed(() => pages[props.view])
</script>