<template>
  <Toaster
    position="top-center"
    :duration="TOAST_DURATION_MS"
    :offset="64"
  />
</template>

<script setup lang="ts">
import { Toaster } from 'vue-sonner'
import { TOAST_DURATION_MS } from '../../composables/use-toast'
</script>
