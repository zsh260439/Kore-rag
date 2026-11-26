<template>
  <ModuleShell title="链路追踪" subtitle="已登记运行链路与检索证据，点击行查看明细">
    <section v-if="section === 'list'" aria-label="运行列表">
      <div v-if="listLoading" class="py-14 text-center text-sm text-muted-foreground">
        加载中…
      </div>

      <Empty v-else-if="rows.length === 0">
        <EmptyHeader>
          <EmptyTitle>暂无运行记录</EmptyTitle>
          <EmptyDescription>完成一次问答后可查看链路与证据</EmptyDescription>
        </EmptyHeader>
      </Empty>

      <div v-else class="flex flex-col gap-2">
        <button
          v-for="row in rows"
          :key="row.runId"
          type="button"
          class="flex w-full items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-left transition-colors hover:bg-muted"
          @click="openRow(row)"
        >
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <span class="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                {{ row.query }}
              </span>
              <Badge :variant="badgeVariant(row.statusTone)">{{ row.statusLabel }}</Badge>
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span class="font-mono">{{ row.runId }}</span>
              <span class="font-mono">{{ row.conversationId }}</span>
              <span>{{ row.modeLabel }}</span>
              <span v-if="row.think">深度思考</span>
              <span>{{ row.model }}</span>
              <span>{{ row.startedAt }}</span>
            </div>
          </div>
          <AppIcon name="i-chev" class="size-4 shrink-0 rotate-180 text-muted-foreground" />
        </button>
      </div>
    </section>

    <section v-else aria-label="运行详情">
      <Button variant="secondary" class="mb-4" @click="back">
        <AppIcon name="i-chev" class="size-4 rotate-180" />
        返回列表
      </Button>

      <div v-if="detailLoading" class="py-14 text-center text-sm text-muted-foreground">
        加载中…
      </div>

      <Empty v-else-if="detail === null || !detail.hasData">
        <EmptyHeader>
          <EmptyTitle>暂无链路详情</EmptyTitle>
          <EmptyDescription>该运行未登记可查看的状态或负载数据</EmptyDescription>
        </EmptyHeader>
      </Empty>

      <template v-else>
        <div class="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-4 py-3">
          <span class="font-mono text-sm text-foreground">{{ detail.runId }}</span>
          <Badge :variant="badgeVariant(detail.statusTone)">{{ detail.statusLabel }}</Badge>
        </div>

        <Separator class="my-4" />

        <pre
          v-if="detail.payloadText"
          class="max-h-[480px] overflow-auto rounded-lg border border-border bg-muted p-4 font-mono text-xs leading-relaxed text-foreground"
        >{{ detail.payloadText }}</pre>
        <p v-else class="text-sm text-muted-foreground">该运行未登记负载明细。</p>
      </template>
    </section>
  </ModuleShell>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import type { BadgeVariants } from '@/components/ui/badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import AppIcon from '@/components/ui/AppIcon.vue'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Separator } from '@/components/ui/separator'
import ModuleShell from '../ModuleShell.vue'
import { fetchRunDetail, fetchRuns } from '@/api/runs'
import { useModuleNav } from '@/modules/module-nav'
import {
  summarizeDetail,
  summarizeRow,
  type StatusTone,
  type TraceDetail,
  type TraceRow,
} from './trace-view'

type TraceSection = 'list' | 'detail'

const { section, detailId, open, back } = useModuleNav<TraceSection>('list')

const rows = ref<TraceRow[]>([])
const listLoading = ref(true)
const detail = ref<TraceDetail | null>(null)
const detailLoading = ref(false)

async function loadRuns() {
  const result = await fetchRuns()
  listLoading.value = false
  rows.value = result.ok ? result.runs.map(summarizeRow) : []
}

function openRow(row: TraceRow) {
  open('detail', row.runId)
}

watch(
  detailId,
  async (id) => {
    if (id === null) {
      detail.value = null
      return
    }
    detailLoading.value = true
    detail.value = null
    const result = await fetchRunDetail(id)
    detailLoading.value = false
    detail.value = summarizeDetail(id, result)
  },
  { immediate: true },
)

function badgeVariant(tone: StatusTone): BadgeVariants['variant'] {
  switch (tone) {
    case 'danger':
      return 'destructive'
    case 'running':
    case 'success':
      return 'secondary'
    default:
      return 'outline'
  }
}

onMounted(loadRuns)
</script>
