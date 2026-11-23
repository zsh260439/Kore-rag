<script setup lang="ts">
import AppIcon from '../ui/AppIcon.vue'

const actions = [
  { icon: 'i-copy', label: '复制' },
  { icon: 'i-retry', label: '重新生成' },
  { icon: 'i-trace', label: '查看链路' },
  { icon: 'i-up', label: '有帮助' },
  { icon: 'i-down', label: '没帮助' }
]
</script>

<template>
  <div class="mt-3 flex items-center gap-[3px] opacity-0 transition-opacity group-hover/msg:opacity-100 focus-within:opacity-100">
    <template v-for="(action, index) in actions" :key="action.label">
      <span v-if="index === 3" class="mx-1 h-3 w-px bg-line2" />
      <button
        type="button"
        class="grid size-8 place-items-center rounded-r1 text-ink3 transition-colors hover:bg-[#eef0f3] hover:text-ink"
        :aria-label="action.label"
      >
        <AppIcon :name="action.icon" class="size-[16.5px]" />
      </button>
    </template>
  </div>
</template>
