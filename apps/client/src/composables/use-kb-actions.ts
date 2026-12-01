/**
 * 负责：知识库详情的上传、删除、回收站、重建与批量操作。
 * 不负责：加载/快照/轮询、列表筛选、命中测试。
 * 被谁调用：KbDetailPanel。
 */
import { ref, type Ref } from 'vue'
import type {
  KnowledgeDocumentSummary,
  KnowledgeTrashDocument,
} from '@kore/share-type'
import {
  buildKbIndex,
  deleteDocument,
  fetchKbTrash,
  restoreDocument,
  uploadDocument,
} from '@/api/knowledge'
import type { KbStats } from '@/api/knowledge'
import { indexBuildNotice, writeFailureNotice } from '@/components/console/knowledge/kb-mappers'
import { useToast } from '@/composables/use-toast'

export function useKbActions(options: {
  kbId: string
  stats: Ref<KbStats | null>
  selectedIds: Ref<Set<string>>
  reload: () => Promise<void>
  startWatch: () => void
  closeSheet: () => void
}) {
  const { push } = useToast()
  const busy = ref(false)
  const uploading = ref(false)
  const uploadFile = ref<File | null>(null)
  const removingDoc = ref<{ id: string; name: string } | null>(null)
  const trashOpen = ref(false)
  const trashLoading = ref(false)
  const trashFailed = ref(false)
  const trashDocuments = ref<KnowledgeTrashDocument[]>([])
  const bulkRemoving = ref(false)

  function openUpload(): void {
    uploadFile.value = null
    uploading.value = true
  }

  function onFilePick(event: Event): void {
    uploadFile.value = (event.target as HTMLInputElement).files?.[0] ?? null
  }

  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  }

  async function submitUpload(): Promise<void> {
    if (uploadFile.value === null) return
    busy.value = true
    const result = await uploadDocument(options.kbId, uploadFile.value)
    busy.value = false
    if (!result.ok) {
      push(writeFailureNotice(result))
      return
    }
    uploading.value = false
    const { indexing } = result
    push(
      indexing.status === 'indexed'
        ? `已上传并切分 ${indexing.chunks} 块` +
          (indexing.embeddedChunks === indexing.chunks
            ? '，向量已生成'
            : `；向量未生成：${indexing.embeddingError ?? '未知原因'}`)
        : `已上传，但解析失败：${indexing.reason ?? '未知原因'}`
    )
    await options.reload()
  }

  function askDeleteDocument(row: { id: string; name: string }): void {
    removingDoc.value = { id: row.id, name: row.name }
  }

  function askDeleteFromSheet(document: KnowledgeDocumentSummary): void {
    options.closeSheet()
    removingDoc.value = { id: document.id, name: document.name }
  }

  async function confirmDeleteDocument(): Promise<void> {
    if (removingDoc.value === null) return
    busy.value = true
    const result = await deleteDocument(options.kbId, removingDoc.value.id)
    busy.value = false
    if (!result.ok) {
      push(writeFailureNotice(result))
      return
    }
    removingDoc.value = null
    push('已移入回收站')
    await options.reload()
  }

  async function openTrash(): Promise<void> {
    trashOpen.value = true
    trashLoading.value = true
    trashFailed.value = false
    const result = await fetchKbTrash(options.kbId)
    trashDocuments.value = result.documents
    trashFailed.value = !result.ok
    trashLoading.value = false
  }

  async function restore(documentId: string): Promise<void> {
    busy.value = true
    const result = await restoreDocument(options.kbId, documentId)
    busy.value = false
    if (!result.ok) {
      push(writeFailureNotice(result))
      return
    }
    push('已恢复文档')
    await Promise.all([options.reload(), openTrash()])
  }

  async function rebuildDocument(documentId: string): Promise<void> {
    busy.value = true
    push('开始重建该文档分块，完成后状态会自动更新')
    options.startWatch()
    const result = await buildKbIndex(options.kbId, { documentIds: [documentId] })
    busy.value = false
    if (!result.ok) {
      push(writeFailureNotice(result))
      return
    }
    push(indexBuildNotice(result))
    if (result.status !== 'failed') await options.reload()
  }

  function nextVersionLabel(): string {
    const versions = options.stats.value?.indexVersions ?? []
    const numbers = versions
      .map((version) => /^v(\d+)$/.exec(version.label)?.[1])
      .filter((value): value is string => value !== undefined)
      .map(Number)
    return `v${numbers.length > 0 ? Math.max(...numbers) + 1 : versions.length + 1}`
  }

  async function rebuildAll(): Promise<void> {
    busy.value = true
    const label = nextVersionLabel()
    push(`开始新建 ${label}，正在重建分块…`)
    options.startWatch()
    const result = await buildKbIndex(options.kbId, { label })
    busy.value = false
    if (!result.ok) {
      push(writeFailureNotice(result))
      return
    }
    push(indexBuildNotice(result))
    await options.reload()
  }

  async function rebuildFromSheet(document: KnowledgeDocumentSummary): Promise<void> {
    await rebuildDocument(document.id)
  }

  async function rebuildSelected(): Promise<void> {
    const ids = [...options.selectedIds.value]
    if (ids.length === 0) return
    busy.value = true
    push(`开始重建 ${ids.length} 篇文档的分块，完成后状态会自动更新`)
    options.startWatch()
    const result = await buildKbIndex(options.kbId, { documentIds: ids })
    busy.value = false
    if (!result.ok) {
      push(writeFailureNotice(result))
      return
    }
    push(indexBuildNotice(result))
    await options.reload()
  }

  async function confirmBulkRemove(): Promise<void> {
    const ids = [...options.selectedIds.value]
    bulkRemoving.value = false
    if (ids.length === 0) return
    busy.value = true
    const failures: string[] = []
    const failedIds: string[] = []
    for (const id of ids) {
      const result = await deleteDocument(options.kbId, id)
      if (!result.ok) {
        failures.push(result.message)
        failedIds.push(id)
      }
    }
    busy.value = false
    push(
      failures.length === 0
        ? `已移入回收站 ${ids.length} 份文档`
        : `${ids.length - failures.length} 份已移入回收站，${failures.length} 份失败：${failures.slice(0, 3).join('；')}${failures.length > 3 ? ' 等' : ''}`
    )
    await options.reload()
    // 刷新会清空选择；把失败的留在选中态，用户可以直接重试
    if (failedIds.length > 0) options.selectedIds.value = new Set(failedIds)
  }

  return {
    busy,
    uploading,
    uploadFile,
    removingDoc,
    trashOpen,
    trashLoading,
    trashFailed,
    trashDocuments,
    bulkRemoving,
    openUpload,
    onFilePick,
    formatBytes,
    submitUpload,
    askDeleteDocument,
    askDeleteFromSheet,
    confirmDeleteDocument,
    openTrash,
    restore,
    rebuildDocument,
    rebuildAll,
    rebuildFromSheet,
    rebuildSelected,
    confirmBulkRemove,
  }
}
