/**
 * 负责：知识库列表的路由快照、汇总统计与整库重建。
 * 不负责：新建/编辑/删除弹窗（留在 KbListPanel）。
 * 被谁调用：KbListPanel。
 */
import { computed, onMounted, ref } from 'vue'
import type { ConsoleStats, KnowledgeBaseStats, KnowledgeBaseSummary } from '@kore/share-type'
import type { IndexBuildResult } from '@kore/share-type'
import {
  buildKbIndex,
  fetchKbStats,
  fetchKnowledgeBases,
  type KnowledgeWriteResult,
} from '@/api/knowledge'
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
  const rebuildStorageKey = `ui:kb-rebuild-all|${resolveBaseUrl()}`
  const restored = readKnowledgeSnapshot<ListSnapshot>(snapshotKey)
  const { push } = useToast()

  interface RebuildRecord {
    ids: string[]
    done: string[]
    startedAt: string
  }

  function readRebuildRecord(): RebuildRecord | null {
    try {
      const raw = localStorage.getItem(rebuildStorageKey)
      if (raw === null) return null
      const parsed = JSON.parse(raw) as RebuildRecord
      if (!Array.isArray(parsed.ids) || !Array.isArray(parsed.done)) return null
      if (parsed.done.length >= parsed.ids.length) return null
      return parsed
    } catch {
      return null
    }
  }

  function writeRebuildRecord(record: RebuildRecord | null): void {
    try {
      if (record === null) localStorage.removeItem(rebuildStorageKey)
      else localStorage.setItem(rebuildStorageKey, JSON.stringify(record))
    } catch {
      // 隐私模式禁用存储时只保留当前进程内进度
    }
  }

  const list = ref<KnowledgeBaseSummary[]>(restored?.list ?? [])
  const statsById = ref<Partial<Record<string, KnowledgeBaseStats | null>>>(restored?.statsById ?? {})
  const stats = ref<ConsoleStats | null>(restored?.stats ?? null)
  const loaded = ref(restored !== null)
  const loadFailed = ref(false)
  const statsFailed = ref(false)
  const loading = ref(restored === null)
  const busy = ref(false)
  const rebuilding = ref(false)
  const currentKbName = ref<string | null>(null)
  const rebuildRecord = ref<RebuildRecord | null>(readRebuildRecord())

  const resumeCount = computed(() => {
    const record = rebuildRecord.value
    return record === null ? 0 : record.ids.length - record.done.length
  })

  const rebuildProgress = computed(() => {
    const record = rebuildRecord.value
    if (record === null) return ''
    const done = record.done.length
    const total = record.ids.length
    if (rebuilding.value) {
      return `全部重建 ${done}/${total}${currentKbName.value ? ` · 当前：${currentKbName.value}` : ''}`
    }
    return `上次全部重建未完成：剩余 ${total - done} 个，点击“继续重建”接着跑`
  })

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
    if (rebuilding.value) return
    const existing = rebuildRecord.value
    const record: RebuildRecord =
      existing !== null && existing.done.length < existing.ids.length
        ? existing
        : {
            ids: list.value.map((kb) => kb.id),
            done: [],
            startedAt: new Date().toISOString(),
          }
    if (record.ids.length === 0) return

    rebuilding.value = true
    rebuildRecord.value = record
    writeRebuildRecord(record)
    busy.value = true
    push(`开始重建 ${record.ids.length - record.done.length} 个知识库，完成后状态会自动更新`)
    const results: Array<KnowledgeWriteResult<IndexBuildResult>> = []
    // 串行触发；刷新后从记录里恢复剩余项，不重复已完成的知识库。
    for (const kb of list.value) {
      if (record.done.includes(kb.id)) continue
      currentKbName.value = kb.name
      const result = await buildKbIndex(kb.id)
      results.push(result)
      // 已在重建中的知识库直接跳过，服务端锁会保证不会重复开构建
      if (!result.ok && result.code !== 'BUILD_IN_PROGRESS') continue
      record.done = [...record.done, kb.id]
      rebuildRecord.value = { ...record }
      writeRebuildRecord(record)
    }
    currentKbName.value = null
    rebuilding.value = false
    rebuildRecord.value = null
    writeRebuildRecord(null)
    busy.value = false
    const failed = results.filter(
      (result): result is Extract<KnowledgeWriteResult<IndexBuildResult>, { ok: false }> =>
        !result.ok && result.code !== 'BUILD_IN_PROGRESS',
    )
    const completed = results.filter(
      (result): result is Extract<KnowledgeWriteResult<IndexBuildResult>, { ok: true }> => result.ok,
    )
    completed.forEach((result) => push(indexBuildNotice(result)))
    failed.forEach((result) => push(writeFailureNotice(result)))
    if (results.some((result) => !result.ok && result.code === 'BUILD_IN_PROGRESS')) {
      push('部分知识库已有重建在进行，已跳过，避免重复构建')
    }
    // 有成功或跳过的库才回读；全部失败保持原列表与错误提示，避免无意义刷新
    if (completed.length > 0 || results.some((result) => !result.ok && result.code === 'BUILD_IN_PROGRESS')) {
      await loadAll({ silent: true })
    }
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
    rebuilding,
    rebuildProgress,
    resumeCount,
    loadAll,
    rebuildAll,
  }
}
