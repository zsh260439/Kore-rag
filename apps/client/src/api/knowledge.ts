import type {
  KnowledgeBaseStats,
  KnowledgeBaseSummary,
  KnowledgeDocumentSummary,
} from '@kore/share-type'
import { getJson } from './http-get'

export interface KnowledgeListResult {
  ok: boolean
  knowledgeBases: KnowledgeBaseSummary[]
}

export interface KbDetailResult {
  ok: boolean
  stats: KnowledgeBaseStats | null
  documents: KnowledgeDocumentSummary[]
}

/** GET /api/knowledge-bases：真实 KB 列表；端点不可达时返回空列表。 */
export async function fetchKnowledgeBases(baseUrl?: string): Promise<KnowledgeListResult> {
  const raw = await getJson<{ knowledgeBases?: unknown }>('/api/knowledge-bases', baseUrl)
  return {
    ok: raw !== null,
    knowledgeBases: Array.isArray(raw?.knowledgeBases)
      ? (raw.knowledgeBases as KnowledgeBaseSummary[])
      : [],
  }
}

/** 并行拉取单 KB 统计（含索引版本）与文档列表，任一失败该侧为 null/空。 */
export async function fetchKbDetail(kbId: string, baseUrl?: string): Promise<KbDetailResult> {
  const id = encodeURIComponent(kbId)
  const [statsRaw, docsRaw] = await Promise.all([
    getJson<KnowledgeBaseStats>(`/api/knowledge-bases/${id}/stats`, baseUrl),
    getJson<{ documents?: unknown }>(`/api/knowledge-bases/${id}/documents`, baseUrl),
  ])

  return {
    ok: statsRaw !== null || docsRaw !== null,
    stats: statsRaw,
    documents: Array.isArray(docsRaw?.documents)
      ? (docsRaw.documents as KnowledgeDocumentSummary[])
      : [],
  }
}
