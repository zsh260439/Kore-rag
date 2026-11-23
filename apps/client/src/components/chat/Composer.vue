<script setup lang="ts">
import AppIcon from '../ui/AppIcon.vue'

const tools = [
  { icon: 'i-attach', label: '添加附件', on: false },
  { icon: 'i-at', label: '引用文档', on: false },
  { icon: 'i-act', label: '深度思考', on: false },
  { icon: 'i-web', label: '联网检索', on: true },
  { icon: 'i-retry', label: '查询改写', on: false }
]
</script>

<template>
  <div class="mx-auto w-full max-w-[760px] rounded-[16px] border border-line2 bg-panel shadow-[0_1px_2px_rgb(32_42_48_/_0.04),0_12px_28px_-24px_rgb(32_42_48_/_0.35)] focus-within:border-[rgb(23_107_117_/_0.45)] focus-within:ring-[3px] focus-within:ring-[rgb(23_107_117_/_0.07)]">
    <textarea
      rows="1"
      class="block max-h-[240px] min-h-[46px] w-full resize-none bg-transparent px-3.5 pt-3 text-[14px] leading-[1.6] placeholder:text-ink4 focus:outline-none"
      placeholder="问点什么，或 @ 引用文档"
      aria-label="输入问题"
    />

    <div class="flex items-center gap-2 px-2 pt-[7px] pb-2">
      <div class="flex min-w-0 flex-1 items-center">
        <button
          v-for="tool in tools"
          :key="tool.label"
          type="button"
          class="grid size-7 place-items-center rounded-r2 transition-colors"
          :class="tool.on ? 'bg-soft text-accent' : 'text-ink4 hover:bg-sunk hover:text-ink2'"
          :aria-label="tool.label"
          :aria-pressed="tool.on"
        >
          <AppIcon :name="tool.icon" class="size-[15px]" />
        </button>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="grid size-[30px] place-items-center rounded-full bg-sunk text-ink4"
          aria-label="发送"
          disabled
        >
          <AppIcon name="i-send" class="size-[15px]" />
        </button>
      </div>
    </div>
  </div>
</template>
