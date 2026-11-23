<script setup lang="ts">
defineProps<{ name: string; class?: string }>()
</script>

<template>
  <svg
    class="size-4 shrink-0 fill-none stroke-current"
    :class="$props.class"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <use :href="`/icons.svg#${name}`" />
  </svg>
</template>
