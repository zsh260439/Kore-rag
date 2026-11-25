<template>
  <!-- 官方 createReusableTemplate 约定：Define 必须先于 Reuse 渲染（provide/inject）。 -->
  <DefineStepLine v-slot="{ step }">
    <TraceLine :status="statusOf(step)">
      <TraceIcon>
        <LoaderCircleIcon v-if="step.state === 'run'" class="animate-spin" />
        <CircleAlertIcon v-else-if="step.state === 'failed'" />
        <CircleCheckIcon v-else />
      </TraceIcon>
      <TraceTitle>{{ titleOf(step) }}</TraceTitle>
      <TraceDescription v-if="step.sub">{{ step.sub }}</TraceDescription>
      <TraceDescription v-if="step.state !== 'run'">{{ formatMs(step.ms) }}</TraceDescription>
    </TraceLine>
  </DefineStepLine>

  <Trace>
    <TraceCollapsible
      :open="opened.summary ?? running"
      :unmount-on-hide="false"
      @update:open="opened.summary = $event"
    >
      <TraceCollapsibleTrigger>
        <TraceLine :status="summaryStatus">
          <TraceIcon>
            <LoaderCircleIcon v-if="running" class="animate-spin" />
            <CircleAlertIcon v-else-if="summaryStatus === 'error'" />
            <CircleCheckIcon v-else />
          </TraceIcon>
          <TraceTitle>{{ summaryTitle }}</TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>

      <TraceCollapsibleContent>
        <Trace>
          <template v-for="step in steps" :key="step.id">
            <StepLine v-if="!hasDetail(step)" :step="step" />
            <TraceCollapsible
              v-else
              :open="opened.steps[step.id] ?? step.state === 'run'"
              @update:open="opened.steps[step.id] = $event"
            >
              <TraceCollapsibleTrigger>
                <StepLine :step="step" />
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent :class="{ 'whitespace-pre-wrap': !!step.text }">
                <p v-if="step.text">{{ step.text }}</p>
                <div v-if="step.payload.length" class="flex flex-wrap gap-1.5">
                  <Badge v-for="row in step.payload" :key="row.label" variant="secondary">
                    {{ row.label }} {{ row.value }}
                  </Badge>
                </div>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          </template>
        </Trace>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  </Trace>
</template>

<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import { computed, ref } from 'vue'
import type { RunStatus } from '@kore/share-type'
import { Badge } from '@/components/ui/badge'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle
} from '@/components/ui/trace'
import { CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon } from 'lucide-vue-next'
import { formatMs, type ProcessStep } from '../../process/process-steps'

const props = defineProps<{ steps: ProcessStep[]; status: RunStatus }>()

const [DefineStepLine, StepLine] = createReusableTemplate<{ step: ProcessStep }>()

const running = computed(() => props.status === 'run')
const failedCount = computed(() => props.steps.filter((step) => step.state === 'failed').length)
const summaryStatus = computed(() => (running.value ? 'running' : failedCount.value > 0 ? 'error' : undefined))
const summaryTitle = computed(() => `思考过程 · ${props.steps.length} 步${failedCount.value > 0 ? `，${failedCount.value} 步失败` : ''}`)

/** 读者点过的开合状态；未点过时运行中展开、结束后收起（官方 Trace 的 open ?? running 约定）。 */
const opened = ref<{ summary: boolean | undefined; steps: Record<string, boolean | undefined> }>({ summary: undefined, steps: {} })

function statusOf(step: ProcessStep): 'running' | 'error' | undefined {
  return step.state === 'run' ? 'running' : step.state === 'failed' ? 'error' : undefined
}

function titleOf(step: ProcessStep): string {
  return step.state === 'failed' ? `失败：${step.title}` : step.title
}

function hasDetail(step: ProcessStep): boolean {
  return !!step.text || step.payload.length > 0
}
</script>
