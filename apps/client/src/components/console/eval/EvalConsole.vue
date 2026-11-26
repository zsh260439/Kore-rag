<template>
  <main class="eval-shell flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
    <div class="flex min-h-0 flex-1">
      <aside class="flex min-h-0 w-[226px] flex-col border-r border-line bg-panel px-[10px] pb-3" aria-label="评测台侧栏">
        <div class="pb-1 pt-[10px]">
          <button
            type="button"
            class="flex h-8 w-full items-center gap-[7px] rounded-r2 border border-transparent px-[9px] text-[12.5px] text-ink3 transition-colors hover:bg-tint hover:text-ink"
            aria-label="返回对话"
            @click="emit('exit')"
          >
            <ArrowLeft :size="14" />
            <span>返回对话</span>
          </button>
        </div>

        <div class="flex items-baseline gap-2 px-[9px] pb-[14px] pt-[10px]">
          <span class="whitespace-nowrap text-[18px] leading-[18px] font-semibold text-logo">KoreAI</span>
          <span class="eval-mono text-[11.5px] leading-[11.5px] text-ink4">评测台</span>
        </div>

        <nav class="flex flex-col gap-px" aria-label="评测台导航">
          <button
            v-for="item in EVAL_SECTIONS"
            :key="item.id"
            type="button"
            class="flex h-[34px] w-full items-center rounded-r2 px-[9px] text-[13px] transition-colors"
            :class="
              section === item.id
                ? 'bg-soft font-[550] text-accent'
                : 'font-medium text-ink2 hover:bg-sunk hover:text-ink'
            "
            @click="go(item.id)"
          >
            {{ item.label }}
          </button>
        </nav>
      </aside>

      <section class="flex min-w-0 flex-1 flex-col">
        <div class="sticky top-0 z-[5] mx-auto flex h-[46px] w-full max-w-[1080px] items-center gap-[2px] bg-bg px-8 pt-[14px]">
          <button
            v-for="item in EVAL_SECTIONS"
            :key="item.id"
            type="button"
            class="relative flex h-8 items-center rounded-r2 px-[11px] text-[12.5px] transition-colors"
            :class="
              section === item.id
                ? 'font-semibold text-ink after:absolute after:bottom-[-1px] after:left-[11px] after:right-[11px] after:h-[1.5px] after:rounded-[2px] after:bg-accent'
                : 'text-ink3 hover:bg-tint hover:text-ink'
            "
            @click="go(item.id)"
          >
            {{ item.label }}
          </button>
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto">
          <div class="mx-auto w-full max-w-[1080px] px-8 pb-14 pt-[26px]">
            <header class="mb-[22px] flex items-end justify-between gap-5">
              <div class="min-w-0">
                <h1 class="mt-[6px] text-[24px] leading-[30px] font-[650] tracking-[-0.018em] text-ink">
                  {{ meta.label }}
                </h1>
                <p v-if="meta.sub" class="mt-[6px] text-[12.5px] text-ink4">{{ meta.sub }}</p>
              </div>
              <div class="flex flex-shrink-0 items-center gap-2">
                <button
                  v-for="action in meta.actions"
                  :key="action.kind"
                  type="button"
                  disabled
                  class="flex h-[31px] items-center gap-1.5 rounded-r2 px-3 text-[12.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  :class="
                    action.kind === 'primary'
                      ? 'border border-accent bg-accent text-panel hover:bg-accent2'
                      : 'border border-line2 bg-panel text-ink2 hover:border-line3 hover:text-ink'
                  "
                >
                  <Plus v-if="action.kind === 'primary'" :size="13" />
                  {{ action.label }}
                </button>
              </div>
            </header>

            <EvalDash v-if="section === 'dash'" :meta="meta" />
            <EvalTasks v-else-if="section === 'tasks'" :meta="meta" />
            <EvalConfig v-else-if="section === 'config'" :meta="meta" />
            <EvalDataset v-else :meta="meta" />
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft, Plus } from 'lucide-vue-next'
import EvalConfig from './EvalConfig.vue'
import EvalDash from './EvalDash.vue'
import EvalDataset from './EvalDataset.vue'
import EvalTasks from './EvalTasks.vue'
import { EVAL_SECTIONS, sectionById, type EvalSection, type EvalSectionMeta } from './sections'
import { useModuleNav } from '@/modules/module-nav'

const emit = defineEmits<{ exit: [] }>()

const { section, go } = useModuleNav<EvalSection>('dash')

const meta = computed<EvalSectionMeta>(() => sectionById(section.value))
</script>

<style scoped>
/* 基准 #kc-root 实测字体栈（1440x900 headless Edge computed style，docs/evidence/baseline/eval.md）；
   仅评测域使用，按组织者裁决不进 theme.css。 */
.eval-shell {
  --eval-sans:
    'Segoe UI Variable Display', 'Segoe UI Variable Text', 'Segoe UI', 'PingFang SC',
    'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
  --eval-mono: 'Cascadia Mono', SFMono-Regular, Consolas, 'Liberation Mono', monospace;
  font-family: var(--eval-sans);
}

.eval-mono {
  font-family: var(--eval-mono);
}
</style>
