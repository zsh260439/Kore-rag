<template>
  <section class="border-t-0 pt-0" aria-label="活动时间线">
    <div v-if="activities.length > 0" class="flex flex-col border-t border-line">
      <div
        v-for="item in activities"
        :key="item.id"
        class="flex gap-3 border-b border-line py-[11px]"
      >
        <div class="eval-mono w-16 flex-none pt-0.5 text-[12px] text-ink4">{{ formatEvalTime(item.occurredAt, new Date()) }}</div>
        <div class="text-[13px] text-ink2">
          {{ item.message }}
          <span class="text-ink4">· {{ item.kind }}</span>
        </div>
      </div>
    </div>
    <EvalEmpty v-else :title="meta.emptyTitle" :description="meta.emptyDescription" />
  </section>
</template>

<script setup lang="ts">
import type { EvalActivityRow } from '@kore/share-type'
import EvalEmpty from './shared/EvalEmpty.vue'
import { formatEvalTime } from './shared/eval-time'
import type { EvalPageMeta } from './eval-pages'

defineProps<{ meta: EvalPageMeta; activities: EvalActivityRow[] }>()
</script>
