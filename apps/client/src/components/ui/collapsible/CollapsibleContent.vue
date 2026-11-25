<template>
  <CollapsibleContent v-bind="$attrs" force-mount>
    <slot />
  </CollapsibleContent>
</template>

<script setup lang="ts">
import { CollapsibleContent } from 'reka-ui'

defineOptions({ inheritAttrs: false })
</script>