<template>
  <CollapsibleTrigger v-bind="$attrs">
    <slot />
  </CollapsibleTrigger>
</template>

<script setup lang="ts">
import { CollapsibleTrigger } from 'reka-ui'

defineOptions({ inheritAttrs: false })
</script>