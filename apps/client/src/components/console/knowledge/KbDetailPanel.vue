<template>
  <section class="flex flex-col gap-5">
    <div class="flex items-center gap-3">
      <Button variant="secondary" size="sm" @click="emit('back')">
        <AppIcon name="i-chev" class="size-4 rotate-180" />
        返回列表
      </Button>
      <div class="min-w-0">
        <div class="truncate text-[15px] font-semibold text-foreground">{{ kbId }}</div>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Card v-for="card in cards" :key="card.key" class="py-5">
        <CardContent class="flex flex-col gap-2 px-5">
          <CardDescription>{{ card.label }}</CardDescription>
          <CardTitle class="text-[22px] leading-none font-semibold tabular-nums text-foreground">
            {{ formatCount(card.value) }}
          </CardTitle>
        </CardContent>
      </Card>
    </div>

    <Card class="gap-0 p-0">
      <div class="border-b border-border px-5 py-3.5">
        <h3 class="text-[14px] font-semibold text-foreground">文档</h3>
      </div>

      <div v-if="docRows.length > 0">
        <div
          v-for="doc in docRows"
          :key="doc.id"
          class="flex items-center gap-4 border-b border-border px-5 py-4 last:border-b-0"
        >
          <span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
            <AppIcon name="i-doc" class="size-4" />
          </span>
          <span class="flex min-w-0 flex-1 flex-col gap-1">
            <span class="truncate text-[14px] font-medium text-foreground">{{ doc.name }}</span>
            <span class="text-[12px] text-muted-foreground">
              {{ doc.ext }} · {{ doc.chunkCount }} 片段 · 更新于 {{ doc.updatedLabel }}
            </span>
          </span>
          <Badge variant="secondary">{{ doc.statusLabel }}</Badge>
        </div>
      </div>

      <Empty v-else-if="loaded">
        <EmptyHeader>
          <EmptyTitle>暂无文档</EmptyTitle>
          <EmptyDescription>该知识库下还没有已登记的文档</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </Card>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { KnowledgeBaseStats, KnowledgeDocumentSummary } from '@kore/share-type'
import { fetchKbDetail } from '@/api/knowledge'
import AppIcon from '@/components/ui/AppIcon.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import {
  formatCount,
  toDetailCards,
  toDocRows,
  type DocRowModel,
  type StatCardModel,
} from './kb-mappers'

const props = defineProps<{ kbId: string }>()
const emit = defineEmits<{ back: [] }>()

const stats = ref<KnowledgeBaseStats | null>(null)
const documents = ref<KnowledgeDocumentSummary[]>([])
const loaded = ref(false)

async function load() {
  const result = await fetchKbDetail(props.kbId)
  stats.value = result.stats
  documents.value = result.documents
  loaded.value = true
}

watch(() => props.kbId, load, { immediate: true })

const cards = computed<StatCardModel[]>(() => toDetailCards(stats.value))
const docRows = computed<DocRowModel[]>(() => toDocRows(documents.value))
</script>
