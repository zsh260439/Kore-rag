<template>
  <PopoverPortal>
    <PopoverContent v-bind="attrs" :class="cn('z-[75] rounded-r3 border border-line2 bg-panel shadow-sh3', contentClass)">
      <slot />
    </PopoverContent>
  </PopoverPortal>
</template>

<script setup lang="ts">
import { PopoverContent, PopoverPortal } from 'reka-ui'
import { useAttrs } from 'vue'
import { cn } from '../../../lib/utils'

defineProps<{ contentClass?: string }>()
const attrs = useAttrs()

defineOptions({ inheritAttrs: false })
</script>