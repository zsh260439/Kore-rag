<template>
  <ScrollAreaViewport v-bind="$attrs" :class="cn('size-full rounded-[inherit]', viewportClass)">
    <slot />
  </ScrollAreaViewport>
</template>

<script setup lang="ts">
import { ScrollAreaViewport } from 'reka-ui'
import { cn } from '../../../lib/utils'

defineProps<{ viewportClass?: string }>()

defineOptions({ inheritAttrs: false })
</script>