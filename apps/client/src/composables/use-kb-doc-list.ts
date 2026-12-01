/**
 * 负责：知识库详情的文档列表筛选、多选与虚拟滚动状态。
 * 不负责：接口请求、上传/删除/重建动作（见 use-kb-actions）。
 * 被谁调用：KbDetailPanel。
 */
import { computed, nextTick, ref, watch, type Ref } from 'vue'
import { useVirtualList } from '@vueuse/core'
import type { KnowledgeDocumentSummary } from '@kore/share-type'
import {
  matchesTab,
  toDocRows,
  type DocRowModel,
  type DocTabKey,
} from '@/components/console/knowledge/kb-mappers'

const DOC_ROW_HEIGHT = 48
const DOC_VIEWPORT_MAX = 520

export function useKbDocList(
  documents: Ref<KnowledgeDocumentSummary[]>,
  selectedIds: Ref<Set<string>>
) {
  const query = ref('')
  const activeTab = ref<DocTabKey>('all')

  const docRows = computed<DocRowModel[]>(() => toDocRows(documents.value))
  const filtered = computed(() => {
    const q = query.value.trim().toLowerCase()
    return docRows.value.filter((doc) => {
      if (!matchesTab(doc, activeTab.value)) return false
      return !q || doc.name.toLowerCase().includes(q)
    })
  })

  const { list: virtualRows, containerProps, wrapperProps, scrollTo } = useVirtualList(filtered, {
    itemHeight: DOC_ROW_HEIGHT,
    overscan: 6,
  })
  const DOC_VIEWPORT_ROWS = Math.floor(DOC_VIEWPORT_MAX / DOC_ROW_HEIGHT)
  const docViewHeight = computed(() =>
    Math.min(filtered.value.length * DOC_ROW_HEIGHT, DOC_VIEWPORT_ROWS * DOC_ROW_HEIGHT)
  )

  const allSelected = computed(() => {
    const rows = filtered.value
    return rows.length > 0 && rows.every((row) => selectedIds.value.has(row.id))
  })
  const partlySelected = computed(() => selectedIds.value.size > 0 && !allSelected.value)

  function toggleSelect(id: string): void {
    const next = new Set(selectedIds.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    selectedIds.value = next
  }

  function clearSelection(): void {
    selectedIds.value = new Set()
  }

  function toggleSelectAll(): void {
    selectedIds.value = allSelected.value
      ? new Set()
      : new Set(filtered.value.map((row) => row.id))
  }

  // 只跟随筛选条件清选择/回顶：重建轮询每 2 秒换一次 documents 数组，
  // 若监听 filtered 会把用户的选择和滚动位置一起重置。
  watch([activeTab, query], () => {
    clearSelection()
    void nextTick(() => scrollTo(0))
  })

  return {
    query,
    activeTab,
    filtered,
    virtualRows,
    containerProps,
    wrapperProps,
    docViewHeight,
    allSelected,
    partlySelected,
    toggleSelect,
    clearSelection,
    toggleSelectAll,
  }
}
