import type {
  IndexVersionSummary,
  KnowledgeBaseSummary,
  KnowledgeDocumentSummary
} from '@kore/share-type'
import { fetchKbDetail, fetchKnowledgeBases } from './knowledge'

export interface EvalKnowledge {
  kb: KnowledgeBaseSummary | null
  documents: KnowledgeDocumentSummary[]
  indexVersions: IndexVersionSummary[]
}

/** 评测台文档库 / 索引版本共用同一知识域事实源：取第一个 KB 的真实统计与文档。 */
export async function loadEvalKnowledge(baseUrl?: string): Promise<EvalKnowledge> {
  const list = await fetchKnowledgeBases(baseUrl)
  const kb = list.knowledgeBases[0] ?? null
  if (kb === null) return { kb: null, documents: [], indexVersions: [] }

  const detail = await fetchKbDetail(kb.id, baseUrl)
  return {
    kb,
    documents: detail.documents,
    indexVersions: detail.stats?.indexVersions ?? []
  }
}
