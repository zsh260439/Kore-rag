<template>
  <button
    type="button"
    class="flex h-9 w-full items-center gap-2.5 rounded-r2 text-[13.5px] font-semibold transition-colors"
    :class="[
      active ? 'bg-soft text-ink shadow-sh1' : 'text-ink2 hover:bg-sunk hover:text-ink',
      collapsed ? 'justify-center px-0' : 'px-[9px]'
    ]"
    :aria-current="active ? 'page' : undefined"
    :aria-label="collapsed ? label : undefined"
    :title="collapsed ? label : undefined"
    @click="emit('select')"
  >
    <AppIcon :name="icon" class="size-[17px]" />
    <span v-if="!collapsed">{{ label }}</span>
  </button>
</template>

<script setup lang="ts">
import AppIcon from '../ui/AppIcon.vue'

defineProps<{ icon: string; label: string; active?: boolean; collapsed?: boolean }>()
const emit = defineEmits<{ select: [] }>()
</script>