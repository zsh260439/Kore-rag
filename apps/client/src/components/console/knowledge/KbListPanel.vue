<template>
  <section class="flex flex-col gap-4">
    <Card v-if="rows.length > 0" class="gap-0 p-0">
      <button
        v-for="row in rows"
        :key="row.id"
        type="button"
        class="flex w-full items-center gap-4 border-b border-border px-5 py-4 text-left transition-colors last:border-b-0 hover:bg-muted/40"
        @click="emit('open', row.id)"
      >
        <span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
          <AppIcon name="i-kb" class="size-4" />
        </span>
        <span class="flex min-w-0 flex-1 flex-col gap-1">
          <span class="truncate text-[14px] font-medium text-foreground">{{ row.name }}</span>
          <span class="text-[12px] text-muted-foreground">更新于 {{ row.updatedLabel }}</span>
        </span>
        <Badge variant="secondary">{{ row.statusLabel }}</Badge>
        <AppIcon name="i-chev" class="size-4 rotate-180 text-muted-foreground" />
      </button>
    </Card>

    <Empty v-else-if="loaded">
      <EmptyHeader>
        <EmptyTitle>暂无知识库</EmptyTitle>
        <EmptyDescription>创建知识库后可上传文档并建立索引</EmptyDescription>
      </EmptyHeader>
    </Empty>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { KnowledgeBaseSummary } from '@kore/share-type'
import { fetchKnowledgeBases } from '@/api/knowledge'
import AppIcon from '@/components/ui/AppIcon.vue'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { toKbRows, type KbRowModel } from './kb-mappers'

const emit = defineEmits<{ open: [id: string] }>()

const list = ref<KnowledgeBaseSummary[]>([])
const loaded = ref(false)

onMounted(async () => {
  const result = await fetchKnowledgeBases()
  list.value = result.knowledgeBases
  loaded.value = true
})

const rows = computed<KbRowModel[]>(() => toKbRows(list.value))
</script>
