<template>
  <ScrollAreaRoot v-bind="$attrs" :scroll-hide-delay="600" type="hover">
    <slot />
    <ScrollBar />
    <ScrollAreaCorner />
  </ScrollAreaRoot>
</template>

<script setup lang="ts">
import { ScrollAreaCorner, ScrollAreaRoot } from 'reka-ui'
import ScrollBar from './ScrollBar.vue'

defineOptions({ inheritAttrs: false })
</script>