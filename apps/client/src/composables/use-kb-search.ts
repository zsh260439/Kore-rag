/**
 * 负责：知识库命中测试的查询状态、改写开关与分数展示。
 * 不负责：文档列表、上传或版本构建。
 * 被谁调用：KbDetailPanel。
 */
import { ref, watch, type Ref } from 'vue'
import type {
  KnowledgeDocumentSummary,
  KnowledgeSearchDebug,
  KnowledgeSearchHit,
} from '@kore/share-type'
import { searchKb } from '@/api/knowledge'
import { writeFailureNotice } from '@/components/console/knowledge/kb-mappers'
import { useToast } from '@/composables/use-toast'

const REWRITE_STORAGE_KEY = 'koreai.retrieval.rewrite-enabled'

function readRewritePreference(): boolean {
  try {
    const stored = localStorage.getItem(REWRITE_STORAGE_KEY)
    return stored === null ? true : stored === 'true'
  } catch {
    return true
  }
}

export function useKbSearch(
  kbId: string,
  documents: Ref<KnowledgeDocumentSummary[]>,
  openHit: (hit: KnowledgeSearchHit) => void
) {
  const searching = ref(false)
  const searchQuery = ref('')
  const searchHits = ref<KnowledgeSearchHit[]>([])
  const searchDebug = ref<KnowledgeSearchDebug | null>(null)
  const searchSearched = ref(false)
  const searchBusy = ref(false)
  const searchNotice = ref('')
  const searchRewrite = ref(readRewritePreference())
  const { push } = useToast()

  watch(searchRewrite, (enabled) => {
    try {
      localStorage.setItem(REWRITE_STORAGE_KEY, String(enabled))
    } catch {
      // 隐私模式禁用存储时只保留当前选择，不影响检索
    }
  })

  function openSearch(): void {
    searching.value = true
  }

  function clearSearch(): void {
    searchQuery.value = ''
    searchHits.value = []
    searchDebug.value = null
    searchSearched.value = false
    searchNotice.value = ''
  }

  async function runSearch(): Promise<void> {
    if (searchBusy.value) return
    const query = searchQuery.value.trim()
    if (!query) return
    searchBusy.value = true
    searchSearched.value = true
    // 不传 topK：由服务端按当前生效设置（retrieval.previewTopK）决定命中条数
    const result = await searchKb(kbId, { query, rewrite: searchRewrite.value })
    searchBusy.value = false
    if (!result.ok) {
      searchNotice.value =
        result.code === 'INDEX_BUILD_PENDING'
          ? `检索未开放：${result.message}`
          : writeFailureNotice(result)
      searchHits.value = []
      searchDebug.value = null
      return
    }
    searchHits.value = result.hits
    searchDebug.value = result.debug ?? null
    searchNotice.value =
      result.hits.length === 0
        ? '该关键词在当前索引版本下没有命中'
        : result.debug === null || result.debug === undefined
          ? '当前走关键词通道兜底；完整管线接入后显示融合分数与漏斗'
          : ''
  }

  function openHitDocument(hit: KnowledgeSearchHit): void {
    const doc = documents.value.find((item) => item.id === hit.documentId)
    if (doc === undefined) {
      push('该命中文档不在当前列表中')
      return
    }
    searching.value = false
    openHit(hit)
  }

  function scoreTone(score: number | undefined): string {
    if (score === undefined) return 'muted'
    if (score >= 80) return 'success'
    if (score >= 60) return 'warn'
    return 'muted'
  }

  function scoreLabel(hit: KnowledgeSearchHit): string {
    return hit.score === undefined ? '—' : hit.score.toFixed(2)
  }

  function scoreText(value: number | null | undefined): string {
    return typeof value === 'number' ? value.toFixed(4) : '-'
  }

  function bm25Text(hit: KnowledgeSearchHit): string {
    return hit.scoreDetail === undefined ? scoreText(hit.bm25Score) : scoreText(hit.scoreDetail.bm25)
  }

  function matchLabel(hit: KnowledgeSearchHit): string {
    if (hit.scoreDetail === undefined) return 'BM25'
    const bm25 = hit.scoreDetail.bm25 !== null && hit.scoreDetail.bm25 !== undefined
    const vector = hit.scoreDetail.vector !== null && hit.scoreDetail.vector !== undefined
    if (bm25 && vector) return 'BM25 + 向量'
    if (bm25) return 'BM25'
    if (vector) return '向量'
    return '未标记'
  }

  function dropLabel(reason: KnowledgeSearchHit['dropReason']): string {
    if (reason === 'low_score') return '低于阈值'
    if (reason === 'budget') return '上下文预算'
    return '未保留'
  }

  return {
    searching,
    searchQuery,
    searchHits,
    searchDebug,
    searchSearched,
    searchBusy,
    searchNotice,
    searchRewrite,
    openSearch,
    clearSearch,
    runSearch,
    openHitDocument,
    scoreTone,
    scoreLabel,
    scoreText,
    bm25Text,
    matchLabel,
    dropLabel,
  }
}
