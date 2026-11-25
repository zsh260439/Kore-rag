<template>
  <CollapsibleRoot v-bind="$attrs">
    <slot />
  </CollapsibleRoot>
</template>

<script setup lang="ts">
import { CollapsibleRoot } from 'reka-ui'

defineOptions({ inheritAttrs: false })
</script>