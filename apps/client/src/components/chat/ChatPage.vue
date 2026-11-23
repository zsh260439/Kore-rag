<script setup lang="ts">
import PageHeader from '../layout/PageHeader.vue'
import Composer from './Composer.vue'
</script>

<template>
  <main class="flex min-w-0 flex-col">
    <PageHeader title="冷链药品运输温度要求" />

    <section class="flex min-h-0 flex-1 flex-col">
      <div
        class="flex-1 overflow-y-auto px-8"
        style="mask-image: linear-gradient(180deg, #000 0, #000 calc(100% - 26px), rgba(0, 0, 0, 0.06) 100%)"
      >
        <p class="pt-10 text-center text-[13px] text-ink4">消息流在下一个模块接入（MessageTimeline）</p>
      </div>

      <div class="px-8 pt-2.5 pb-[18px]">
        <Composer />
      </div>
    </section>
  </main>
</template>
