<template>
  <div class="mt-3 flex items-center gap-[3px] opacity-0 transition-opacity group-hover/msg:opacity-100 focus-within:opacity-100">
    <template v-for="(action, index) in actions" :key="action.label">
      <span v-if="index === 3" class="mx-1 h-3 w-px bg-line2" />
      <button
        type="button"
        class="grid size-8 place-items-center rounded-r1 text-ink3 transition-colors hover:bg-hover2 hover:text-ink"
        :aria-label="action.label"
        @click="onAction(action)"
      >
        <AppIcon :name="action.icon" class="size-[16.5px]" />
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '../ui/AppIcon.vue'

const emit = defineEmits<{ copy: [] }>()

const actions = [
  { icon: 'i-copy', label: '复制' },
  { icon: 'i-retry', label: '重新生成' },
  { icon: 'i-trace', label: '查看链路' },
  { icon: 'i-up', label: '有帮助' },
  { icon: 'i-down', label: '没帮助' }
]

/** 仅复制已接真实剪贴板；重新生成/链路/反馈待后端事件，不伪造。 */
function onAction(action: { label: string }) {
  if (action.label === '复制') emit('copy')
}
</script>
