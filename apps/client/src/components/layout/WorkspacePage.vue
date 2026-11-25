<template>
  <main class="flex min-h-0 min-w-0 flex-col">
    <section class="mx-auto w-full max-w-[1240px] flex-1 overflow-auto px-8 pt-6 pb-14">
      <div class="mb-5 flex items-end justify-between gap-5">
        <div>
          <h1 class="text-[24px] leading-[1.25] font-[650] tracking-[-0.018em] text-ink">{{ page.title }}</h1>
          <div class="mt-1.5 text-[12.5px] text-ink4">{{ subtitle }}</div>
        </div>
      </div>

      <template v-if="view === 'kb'">
        <div class="mb-4 grid grid-cols-4 gap-3">
          <div v-for="cell in cards" :key="cell.key" class="rounded-r3 border border-line bg-panel px-4 py-3.5">
            <span class="block text-[11px] text-ink4">{{ cell.label }}</span>
            <span class="mt-1.5 block text-[22px] leading-none font-semibold tabular-nums text-ink">
              {{ cell.value === null ? '—' : cell.value.toLocaleString() }}
            </span>
          </div>
        </div>

        <div class="mb-8 flex items-center gap-5 text-[12.5px] text-ink3">
          <span>已索引 <span class="tabular-nums">{{ docStatus.indexed === null ? '—' : docStatus.indexed }}</span></span>
          <span>处理中 <span class="tabular-nums">{{ docStatus.processing === null ? '—' : docStatus.processing }}</span></span>
          <span>失败 <span class="tabular-nums">{{ docStatus.failed === null ? '—' : docStatus.failed }}</span></span>
        </div>
      </template>

      <div class="px-4 py-14 text-center text-ink4">
        <div class="mx-auto mb-3 grid size-8 place-items-center rounded-full bg-sunk">
          <AppIcon :name="page.icon" class="size-4" />
        </div>
        <b class="mb-[5px] block text-[13.5px] font-semibold text-ink2">{{ page.empty }}</b>
        <p class="text-[12.5px]">{{ page.hint }}</p>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppIcon from '../ui/AppIcon.vue'
import { fetchConsoleStats, type ConsoleStats } from '../../api/kb-stats'

const props = defineProps<{ view: 'kb' | 'trace' | 'set' }>()

const pages = {
  kb: { title: '知识库', icon: 'i-db', empty: '暂无知识库', hint: '创建知识库后可上传文档并建立索引' },
  trace: { title: '链路追踪', icon: 'i-act', empty: '暂无运行记录', hint: '完成一次问答后可查看链路与证据' },
  set: { title: '设置', icon: 'i-gear', empty: '暂无可配置项', hint: '接入真实配置后可在此管理模型与检索参数' }
} as const

const page = computed(() => pages[props.view])

const stats = ref<ConsoleStats | null>(null)
const loaded = ref(false)

onMounted(async () => {
  if (props.view !== 'kb') return
  const result = await fetchConsoleStats()
  stats.value = result.stats
  loaded.value = true
})

const cards = computed<Array<{ key: string; label: string; value: number | null }>>(() => [
  { key: 'kb', label: '知识库', value: stats.value?.knowledgeBaseCount ?? null },
  { key: 'doc', label: '文档', value: stats.value?.documentCount ?? null },
  { key: 'chunk', label: '片段', value: stats.value?.chunkCount ?? null },
  { key: 'idx', label: '索引版本', value: stats.value?.indexVersionCount ?? null }
])

const docStatus = computed<{ indexed: number | null; processing: number | null; failed: number | null }>(() => ({
  indexed: stats.value?.documents.indexed ?? null,
  processing: stats.value?.documents.processing ?? null,
  failed: stats.value?.documents.failed ?? null
}))

const subtitle = computed(() => {
  if (!loaded.value) return '—'
  if (!stats.value?.generatedAt) return '统计暂不可用'
  return `更新于 ${new Date(stats.value.generatedAt).toLocaleString()}`
})
</script>
