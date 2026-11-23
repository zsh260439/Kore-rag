<script setup lang="ts">
import AppIcon from '../ui/AppIcon.vue'
import ConversationRow from './ConversationRow.vue'
import SidebarNavItem from './SidebarNavItem.vue'

const nav = [
  { icon: 'i-chat', label: '对话', active: true },
  { icon: 'i-db', label: '知识库' },
  { icon: 'i-act', label: '链路追踪' },
  { icon: 'i-scale', label: '评测台' }
]

const conversations = [
  { group: '今天', title: '冷链药品运输温度要求', active: true },
  { group: '今天', title: '偏差记录的字段口径' },
  { group: '昨天', title: '知识库索引重建记录' }
]
</script>

<template>
  <aside class="flex flex-col overflow-hidden border-r border-line bg-side px-2.5 pt-4 pb-2.5" aria-label="主导航">
    <div class="flex items-center gap-2 px-0.5 pt-1 pb-3.5">
      <span class="text-[19px] leading-none font-semibold tracking-[-0.02em] text-[#2d3a3d]">KoreAI</span>
      <button
        type="button"
        class="ml-auto grid size-7 place-items-center rounded-r2 text-ink3 transition-colors hover:bg-[rgb(32_42_48_/_0.05)] hover:text-ink2"
        aria-label="收起侧栏"
      >
        <AppIcon name="i-side" />
      </button>
    </div>

    <nav class="mt-0.5 flex flex-col gap-px" aria-label="工作台">
      <SidebarNavItem v-for="item in nav" :key="item.label" v-bind="item" />
    </nav>

    <div class="mx-2 mt-2.5 h-px bg-line" />

    <section class="flex min-h-0 flex-1 flex-col border-b border-line pt-3 pb-[11px]" aria-label="会话">
      <div class="flex h-6 items-center gap-1.5 px-[9px]">
        <span class="text-[10.5px] font-medium text-ink4">会话</span>
        <button
          type="button"
          class="ml-auto grid size-7 place-items-center rounded-r2 text-ink4 transition-colors hover:bg-sunk hover:text-ink2"
          aria-label="新会话"
        >
          <AppIcon name="i-plus" class="size-[15px]" />
        </button>
      </div>

      <label
        class="mx-[3px] mt-2 mb-1.5 flex h-[30px] items-center gap-1.5 rounded-r2 border border-transparent px-2 text-ink4 transition-colors focus-within:border-line2 focus-within:bg-panel"
      >
        <AppIcon name="i-search" class="size-[14px]" />
        <input class="w-full text-[13px] placeholder:text-ink4 focus:outline-none" placeholder="搜索会话" />
      </label>

      <div class="flex-1 overflow-auto px-[3px] pb-2.5" role="list">
        <template v-for="(item, index) in conversations" :key="item.title">
          <div
            v-if="index === 0 || conversations[index - 1].group !== item.group"
            class="px-2 pt-[14px] pb-[6px] text-[10px] leading-[10px] font-medium text-ink4"
          >
            {{ item.group }}
          </div>
          <ConversationRow :title="item.title" :active="item.active" />
        </template>
      </div>
    </section>

    <div class="pt-2 pb-0.5">
      <button
        type="button"
        class="flex h-8 w-full items-center gap-[9px] rounded-r2 px-[9px] text-[13px] text-ink3 transition-colors hover:bg-hover hover:text-ink2"
      >
        <AppIcon name="i-gear" class="size-[15px]" />
        <span>设置</span>
      </button>
    </div>
  </aside>
</template>
