<template>
  <ModuleShell>
    <div class="setpage mx-auto min-h-0 w-full max-w-[1320px] overflow-auto">
      <header
        class="sethead sticky top-0 z-[6] flex items-end justify-between gap-5 border-b border-line bg-bg px-8 pb-[14px] pt-[22px]"
      >
        <div>
          <h1 class="text-[24px] leading-[28.8px] font-[650] tracking-[-0.018em] text-ink">设置</h1>
          <div class="sub mt-[5px] text-[12.5px] leading-[18.75px] tabular-nums text-ink4">
            {{ scopeLabelOf(scope) }}
          </div>
        </div>

        <div class="sethead-r flex h-[31px] flex-wrap items-center justify-end gap-2">
          <div class="scope flex h-[31px] items-center gap-2">
            <Tabs :model-value="scope" @update:model-value="onScopeChange">
              <TabsList
                class="seg h-auto gap-[2px] rounded-full bg-sunk p-[3px] shadow-[inset_0_0_0_1px_var(--color-line)]"
              >
                <TabsTrigger
                  v-for="option in SCOPE_OPTIONS"
                  :key="option.id"
                  :value="option.id"
                  class="sg h-[25px] rounded-full px-[11px] py-0 text-[12px] leading-[18px] font-medium text-ink4 data-[state=active]:bg-panel data-[state=active]:text-ink data-[state=active]:shadow-[0_1px_2px_rgb(32_42_48_/_0.03),inset_0_0_0_1px_var(--color-line)]"
                >
                  {{ option.label }}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <button
            type="button"
            class="btn inline-flex h-[31px] items-center gap-1.5 whitespace-nowrap rounded-r2 border border-line2 bg-panel px-3 text-[12.5px] leading-[18.75px] font-medium text-ink2 disabled:cursor-not-allowed"
            disabled
          >
            恢复默认
          </button>
          <button
            type="button"
            class="btn primary inline-flex h-[31px] items-center gap-1.5 whitespace-nowrap rounded-r2 border border-accent bg-accent px-3 text-[12.5px] leading-[18.75px] font-medium text-panel disabled:cursor-not-allowed disabled:border-line disabled:bg-sunk disabled:text-ink4"
            disabled
          >
            保存
          </button>
        </div>
      </header>

      <div
        class="setwrap mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)_280px] items-start gap-8 px-8 pb-16 pt-[18px]"
      >
        <div class="setbody min-w-0">
          <div
            class="stabs flex flex-wrap gap-[2px] border-b border-line pb-[10px] pt-[6px] max-[760px]:flex-nowrap max-[760px]:overflow-x-auto"
            role="tablist"
            aria-label="参数分组"
          />

          <section
            class="scard mb-4 mt-[14px] rounded-r4 border border-line bg-panel px-5 pb-[6px] pt-[18px] shadow-card"
            aria-label="参数配置"
          >
            <Empty class="border-0 p-0 md:p-0">
              <EmptyHeader>
                <EmptyTitle>{{ SETTINGS_EMPTY.title }}</EmptyTitle>
                <EmptyDescription>{{ SETTINGS_EMPTY.description }}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </section>

          <div
            class="sfoot pt-[8px] pb-[2px] text-[11px] leading-[16.5px] tabular-nums text-ink4"
          >
            暂无已登记的参数项 · 目标 {{ scopeLabelOf(scope) }}
          </div>
        </div>

        <aside
          class="setaside sticky top-[96px] flex min-w-0 flex-col gap-3"
          aria-label="参数联动预览"
        >
          <div
            v-for="card in ASIDE_CARDS"
            :key="card.id"
            class="sa rounded-r4 border border-line bg-panel px-[15px] py-[14px]"
          >
            <div
              class="sa-h mb-2 flex items-baseline gap-1.5 text-[12.5px] leading-[18.75px] font-semibold text-ink"
            >
              {{ card.title }}
              <span
                v-if="card.hint"
                class="r ml-auto font-mono text-[10px] leading-[10px] font-normal text-ink4"
                >{{ card.hint }}</span
              >
            </div>

            <div
              v-if="card.id === 'scope'"
              class="sa-r flex items-baseline justify-between gap-2.5 border-b border-dotted border-line py-[5px] text-[11.5px] leading-[17.25px] text-ink4"
            >
              <span>作用域</span>
              <b class="whitespace-nowrap font-mono text-[11.5px] font-medium text-ink">{{
                scopeLabelOf(scope)
              }}</b>
            </div>
            <div v-else class="sa-empty py-[2px] text-[11px] leading-[16.5px] text-ink4">
              {{ card.empty }}
            </div>
          </div>
        </aside>
      </div>
    </div>
  </ModuleShell>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import ModuleShell from '../ModuleShell.vue'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  ASIDE_CARDS,
  SCOPE_OPTIONS,
  SETTINGS_EMPTY,
  scopeLabelOf,
  type SettingsScope,
} from './settings-model'

/** 作用范围为模块内本地状态；配置端点接入前不持久化、不读写后端。 */
const scope = ref<SettingsScope>('global')

function onScopeChange(value: string | number) {
  scope.value = value as SettingsScope
}
</script>
