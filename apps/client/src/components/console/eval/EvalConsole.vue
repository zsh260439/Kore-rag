<template>
  <div class="grid h-full min-h-0 min-w-0 grid-cols-[226px_minmax(0,1fr)] overflow-hidden bg-background">
    <aside class="flex min-h-0 min-w-0 flex-col border-r border-border px-3 pt-4" aria-label="评测台导航">
      <button
        type="button"
        class="mb-4 flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        @click="emit('exit')"
      >
        <ArrowLeft class="size-4" />
        <span>返回对话</span>
      </button>

      <div class="px-2 pb-4">
        <span class="text-[19px] leading-none font-semibold tracking-[-0.02em] text-foreground">评测台</span>
      </div>

      <nav class="flex flex-col gap-px" aria-label="评测台一级导航">
        <button
          v-for="item in EVAL_SECTIONS"
          :key="item.id"
          type="button"
          class="flex h-9 items-center rounded-md px-[9px] text-[13.5px] font-semibold transition-colors"
          :class="
            item.id === section
              ? 'bg-muted text-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          "
          :aria-current="item.id === section ? 'page' : undefined"
          @click="go(item.id)"
        >
          {{ item.label }}
        </button>
      </nav>
    </aside>

    <main class="flex min-h-0 min-w-0 flex-col">
      <section class="mx-auto w-full max-w-[1240px] flex-1 overflow-auto px-8 pt-6 pb-14">
        <header class="mb-5 flex items-end justify-between gap-5">
          <div>
            <h1 class="text-[24px] leading-[1.25] font-[650] tracking-[-0.018em] text-foreground">
              {{ meta.label }}
            </h1>
            <div class="mt-1.5 text-[12.5px] text-muted-foreground">—</div>
          </div>
        </header>

        <Empty>
          <EmptyHeader>
            <EmptyTitle>{{ meta.emptyTitle }}</EmptyTitle>
            <EmptyDescription>{{ meta.emptyDescription }}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft } from 'lucide-vue-next'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { useModuleNav } from '@/modules/module-nav'
import { EVAL_SECTIONS, sectionById, type EvalSection } from './sections'

const emit = defineEmits<{ exit: [] }>()

const { section, go } = useModuleNav<EvalSection>('dash')

const meta = computed(() => sectionById(section.value))
</script>
