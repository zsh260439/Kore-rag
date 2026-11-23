<script setup lang="ts">
import { sampleThread } from '../../dev/sample-thread'
import PageHeader from '../layout/PageHeader.vue'
import Composer from './Composer.vue'
import MessageTimeline from './MessageTimeline.vue'
</script>

<template>
  <main class="flex min-w-0 flex-col">
    <PageHeader title="冷链药品运输温度要求" />

    <section class="flex min-h-0 flex-1 flex-col">
      <MessageTimeline :messages="sampleThread" />

      <div class="px-8 pt-2.5 pb-[18px]">
        <Composer />
      </div>
    </section>
  </main>
</template>
