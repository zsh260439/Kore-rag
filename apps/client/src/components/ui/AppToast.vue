<template>
  <Toaster
    position="top-center"
    :duration="TOAST_DURATION_MS"
    :offset="64"
    :toast-options="{ classes: { toast: 'kore-toast' } }"
  />
</template>

<script setup lang="ts">
import { Toaster } from 'vue-sonner'
import { TOAST_DURATION_MS } from '../../composables/use-toast'
</script>

<style>
.kore-toast {
  background: #202a30 !important;
  color: #f3f3ef !important;
  border: 0 !important;
  border-radius: 999px !important;
  padding: 9px 14px !important;
  font-size: 12.5px !important;
  box-shadow: var(--shadow-composer) !important;
}
</style>