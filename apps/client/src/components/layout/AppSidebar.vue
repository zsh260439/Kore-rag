<template>
  <aside
    class="flex flex-col overflow-hidden border-r border-line bg-side pt-4 pb-2.5"
    :class="collapsed ? 'px-2' : 'px-2.5'"
    aria-label="主导航"
  >
    <div class="flex items-center gap-2 px-0.5 pt-1 pb-3.5" :class="collapsed ? 'justify-center' : ''">
      <span v-if="!collapsed" class="text-[19px] leading-none font-semibold tracking-[-0.02em] text-logo">KoreAI</span>
      <button
        type="button"
        class="grid size-7 place-items-center rounded-r2 text-ink3 transition-colors hover:bg-hover hover:text-ink2"
        :class="collapsed ? '' : 'ml-auto'"
        :aria-label="collapsed ? '展开侧栏' : '收起侧栏'"
        @click="emit('toggle')"
      >
        <AppIcon name="i-side" />
      </button>
    </div>

    <nav class="mt-0.5 flex flex-col gap-px" aria-label="工作台">
      <SidebarNavItem
        v-for="item in nav"
        :key="item.view"
        :icon="item.icon"
        :label="item.label"
        :active="item.view === view"
        :collapsed="collapsed"
        @select="emit('navigate', item.view)"
      />
    </nav>

    <template v-if="!collapsed && view === 'chat'">
      <div class="mx-2 mt-2.5 h-px bg-line" />

      <section class="flex min-h-0 flex-1 flex-col border-b border-line pt-3 pb-[11px]" aria-label="会话">
        <div class="flex h-6 items-center gap-1.5 px-[9px]">
          <span class="text-[10.5px] font-medium text-ink4">会话</span>
          <button
            type="button"
            class="ml-auto grid size-7 place-items-center rounded-r2 text-ink4 transition-colors hover:bg-sunk hover:text-ink2"
            aria-label="新会话"
            @click="emit('new')"
          >
            <AppIcon name="i-plus" class="size-[15px]" />
          </button>
        </div>

        <label
          class="mx-[3px] mt-2 mb-1.5 flex h-[30px] items-center gap-1.5 rounded-r2 border border-transparent px-2 text-ink4 transition-colors focus-within:border-line2 focus-within:bg-panel"
        >
          <AppIcon name="i-search" class="size-[14px]" />
          <input v-model="query" class="w-full text-[13px] placeholder:text-ink4 focus:outline-none" placeholder="搜索会话" aria-label="搜索会话" />
        </label>

        <div class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border">
          <div class="scroll-fade scrollbar-none min-h-0 flex-1 overflow-y-auto" role="list">
            <div class="flex flex-col gap-1.5 p-1.5">
              <div v-if="entries.length === 0" class="px-3 py-2.5 text-[10px] leading-[10px] font-medium text-ink4">
                没有匹配的会话
              </div>
              <template v-for="(entry, index) in entries" :key="entry.conversation.id">
                <div
                  v-if="!query.trim() && entry.group && (index === 0 || entries[index - 1].group !== entry.group)"
                  class="px-3 pt-2 pb-0.5 text-[10px] leading-[10px] font-medium text-ink4"
                >
                  {{ entry.group }}
                </div>
                <ConversationRow
                  :title="entry.conversation.title"
                  :time="entry.time"
                  :active="entry.conversation.id === activeId"
                  @select="emit('select', entry.conversation.id)"
                  @remove="emit('remove', entry.conversation.id)"
                />
              </template>
            </div>
          </div>
        </div>
      </section>
    </template>

    <div class="mt-auto pt-2 pb-0.5">
      <button
        type="button"
        class="flex h-8 w-full items-center gap-[9px] rounded-r2 text-[13px] transition-colors"
        :class="[
          view === 'set' ? 'bg-soft text-ink' : 'text-ink3 hover:bg-hover hover:text-ink2',
          collapsed ? 'justify-center px-0' : 'px-[9px]'
        ]"
        :aria-label="collapsed ? '设置' : undefined"
        :title="collapsed ? '设置' : undefined"
        @click="emit('navigate', 'set')"
      >
        <AppIcon name="i-gear" class="size-[15px]" />
        <span v-if="!collapsed">设置</span>
      </button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import type { SidebarEntry, SidebarView } from '../../composables/use-sidebar'
import AppIcon from '../ui/AppIcon.vue'
import ConversationRow from './ConversationRow.vue'
import SidebarNavItem from './SidebarNavItem.vue'

defineProps<{
  view: SidebarView
  entries: SidebarEntry[]
  activeId: string
  collapsed: boolean
}>()

const emit = defineEmits<{
  navigate: [view: SidebarView]
  toggle: []
  new: []
  select: [id: string]
  remove: [id: string]
}>()

const query = defineModel<string>('query', { required: true })

const nav: Array<{ view: SidebarView; icon: string; label: string }> = [
  { view: 'chat', icon: 'i-chat', label: '对话' },
  { view: 'kb', icon: 'i-db', label: '知识库' },
  { view: 'trace', icon: 'i-act', label: '链路追踪' },
  { view: 'eval', icon: 'i-scale', label: '评测台' }
]
</script>
