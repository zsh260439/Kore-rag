<script setup lang="ts">
import AppIcon from '../ui/AppIcon.vue'

defineProps<{ title: string; active?: boolean }>()
</script>

<template>
  <div
    class="group flex h-8 w-full items-center gap-[7px] rounded-r2 px-2 text-[13px] font-[550] transition-colors"
    :class="active ? 'bg-[rgb(23_107_117_/_0.07)] text-ink' : 'text-ink2 hover:bg-[rgb(32_42_48_/_0.045)]'"
    role="listitem"
    tabindex="0"
  >
    <span class="min-w-0 flex-1 truncate">{{ title }}</span>
    <button
      type="button"
      class="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
      aria-label="删除会话"
    >
      <AppIcon name="i-x" class="size-3.5 text-ink4 hover:text-err" />
    </button>
  </div>
</template>
