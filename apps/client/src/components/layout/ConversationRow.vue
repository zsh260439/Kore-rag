<template>
  <div
    class="group flex h-8 w-full items-center gap-[7px] rounded-r2 px-2 text-[13px] font-[550] transition-colors"
    :class="active ? 'bg-[rgb(23_107_117_/_0.07)] text-ink' : 'text-ink2 hover:bg-tint'"
    role="listitem"
    tabindex="0"
    :title="title"
    @click="emit('select')"
    @keydown.enter.prevent="emit('select')"
    @keydown.space.prevent="emit('select')"
  >
    <span class="min-w-0 flex-1 truncate">{{ title }}</span>
    <span class="shrink-0 text-[11px] font-normal tabular-nums text-ink4">{{ time }}</span>
    <button
      type="button"
      class="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
      aria-label="删除会话"
      @click.stop="emit('remove')"
    >
      <AppIcon name="i-x" class="size-3.5 text-ink4 hover:text-err" />
    </button>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '../ui/AppIcon.vue'

defineProps<{ title: string; time: string; active?: boolean }>()
const emit = defineEmits<{ select: []; remove: [] }>()
</script>
