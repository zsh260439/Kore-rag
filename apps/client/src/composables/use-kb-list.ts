/**
 * 负责：知识库列表的路由快照、汇总统计与整库重建。
 * 不负责：新建/编辑/删除弹窗（留在 KbListPanel）。
 * 被谁调用：KbListPanel。
 */
import { onMounted, ref } from 'vue'
import type { ConsoleStats, KnowledgeBaseStats, KnowledgeBaseSummary } from '@kore/share-type'
import { buildKbIndex, fetchKbStats, fetchKnowledgeBases } from '@/api/knowledge'
import { fetchConsoleStats } from '@/api/kb-stats'
import { readKnowledgeSnapshot, writeKnowledgeSnapshot } from '@/api/knowledge-cache'
import { resolveBaseUrl } from '@/api/chat-transport'
import { indexBuildNotice, writeFailureNotice } from '@/components/console/knowledge/kb-mappers'
import { useToast } from '@/composables/use-toast'

interface ListSnapshot {
  list: KnowledgeBaseSummary[]
  stats: ConsoleStats | null
  statsById: Partial<Record<string, KnowledgeBaseStats | null>>
}

export function useKbList() {
  const snapshotKey = `ui:kb-list|${resolveBaseUrl()}`
  const restored = readKnowledgeSnapshot<ListSnapshot>(snapshotKey)
  const { push } = useToast()

  const list = ref<KnowledgeBaseSummary[]>(restored?.list ?? [])
  const statsById = ref<Partial<Record<string, KnowledgeBaseStats | null>>>(restored?.statsById ?? {})
  const stats = ref<ConsoleStats | null>(restored?.stats ?? null)
  const loaded = ref(restored !== null)
  const loadFailed = ref(false)
  const statsFailed = ref(false)
  const loading = ref(restored === null)
  const busy = ref(false)

  async function loadAll(options: { silent?: boolean } = {}): Promise<void> {
    if (!options.silent) loading.value = true
    const [listResult, statsResult] = await Promise.all([fetchKnowledgeBases(), fetchConsoleStats()])
    loadFailed.value = !listResult.ok
    statsFailed.value = !statsResult.ok || statsResult.stats === null
    list.value = listResult.knowledgeBases
    stats.value = statsResult.stats
    loaded.value = true

    const entries = await Promise.all(
      list.value.map(async (kb) => [kb.id, await fetchKbStats(kb.id)] as const)
    )
    statsById.value = Object.fromEntries(entries)
    if (entries.some(([, item]) => item === null)) statsFailed.value = true
    loading.value = false
    if (listResult.ok) {
      writeKnowledgeSnapshot(snapshotKey, {
        list: list.value,
        stats: stats.value,
        statsById: statsById.value,
      })
    }
  }

  // 已经渲染过同一路由就直接复用快照：不重新拉接口，也不再闪一次「正在加载」
  onMounted(() => {
    if (restored === null) void loadAll()
  })

  async function rebuildAll(): Promise<void> {
    busy.value = true
    push(`开始重建 ${list.value.length} 个知识库，完成后状态会自动更新`)
    // 串行触发，避免 KB 数量大时瞬间并发打满后端构建队列。
    const results = []
    for (const kb of list.value) {
      results.push(await buildKbIndex(kb.id))
    }
    busy.value = false
    const failed = results.filter((result) => !result.ok)
    const completed = results.filter((result) => result.ok)
    completed.forEach((result) => push(indexBuildNotice(result)))
    failed.forEach((result) => push(writeFailureNotice(result)))
    // 有任意一个 KB 构建成功（含 partial）就回读：成功库的新计数必须立刻可见。
    if (completed.length > 0) await loadAll()
  }

  return {
    list,
    statsById,
    stats,
    loaded,
    loadFailed,
    statsFailed,
    loading,
    busy,
    loadAll,
    rebuildAll,
  }
}
