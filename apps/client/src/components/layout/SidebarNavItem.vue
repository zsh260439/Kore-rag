<template>
  <button
    type="button"
    class="flex h-9 w-full items-center gap-2.5 rounded-r2 px-[9px] text-[13.5px] font-semibold transition-colors"
    :class="active ? 'bg-soft text-ink shadow-sh1' : 'text-ink2 hover:bg-sunk hover:text-ink'"
    :aria-current="active ? 'page' : undefined"
    @click="emit('select')"
  >
    <AppIcon :name="icon" class="size-[17px]" />
    <span>{{ label }}</span>
  </button>
</template>

<script setup lang="ts">
import AppIcon from '../ui/AppIcon.vue'

defineProps<{ icon: string; label: string; active?: boolean }>()
const emit = defineEmits<{ select: [] }>()
</script>
