<template>
  <div class="flex flex-col">
    <section v-if="todos.length > 0" class="flex flex-col border-t border-line">
      <div
        v-for="item in todos"
        :key="item.id"
        class="flex items-start gap-[10px] border-b border-line py-[11px] last:border-b-0 last:pb-0"
      >
        <div class="mt-px grid size-6 flex-none place-items-center rounded-[4px]" :class="TONE[item.severity]">
          <component :is="ICON[item.severity]" :size="14" />
        </div>
        <div class="min-w-0 flex-1">
          <b class="mb-0.5 block text-[13.5px] font-medium text-ink">{{ item.title }}</b>
          <p class="text-[12.5px] leading-[1.5] text-ink3">{{ item.detail }}</p>
        </div>
        <button
          type="button"
          class="h-[22px] flex-none rounded-[3px] px-1.5 text-[12.5px] text-ink3 hover:bg-[#eef1f5] hover:text-ink"
          @click="emit('go', item.targetPage as EvalPageId)"
        >
          {{ item.actionLabel }}
        </button>
      </div>
    </section>
    <EvalEmpty v-else :title="meta.emptyTitle" :description="meta.emptyDescription" />
  </div>
</template>

<script setup lang="ts">
import { CircleAlert, Clock, X } from 'lucide-vue-next'
import type { EvalTodoRow } from '@kore/share-type'
import EvalEmpty from './shared/EvalEmpty.vue'
import type { EvalPageMeta } from './eval-pages'
import type { EvalPageId } from './eval-nav'

defineProps<{ meta: EvalPageMeta; todos: EvalTodoRow[] }>()

const emit = defineEmits<{ go: [page: EvalPageId] }>()

const ICON = { err: X, warn: CircleAlert, info: Clock }
const TONE: Record<EvalTodoRow['severity'], string> = {
  err: 'bg-errbg text-err',
  warn: 'bg-warnbg text-warn',
  info: 'bg-sunk text-ink2'
}
</script>
