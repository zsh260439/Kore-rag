<template>
  <ScrollAreaScrollbar
    v-bind="$attrs"
    :orientation="orientation"
    :class="cn(
      'flex touch-none select-none p-[2px] transition-colors',
      orientation === 'vertical' && 'h-full w-[8px] border-l border-l-transparent',
      orientation === 'horizontal' && 'h-[8px] flex-col border-t border-t-transparent',
      scrollbarClass
    )"
  >
    <ScrollAreaThumb class="relative flex-1 rounded-full bg-line3" />
  </ScrollAreaScrollbar>
</template>

<script setup lang="ts">
import { ScrollAreaScrollbar, ScrollAreaThumb } from 'reka-ui'
import { cn } from '../../../lib/utils'

withDefaults(defineProps<{ orientation?: 'vertical' | 'horizontal'; scrollbarClass?: string }>(), {
  orientation: 'vertical'
})

defineOptions({ inheritAttrs: false })
</script>