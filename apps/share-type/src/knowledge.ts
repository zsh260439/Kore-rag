/**
 * Console 知识库 / 文档 / 索引版本管理契约（02 §9 KB / 文档 / 索引版本行）。
 * 统计计数全部来自真实 kore 表 COUNT/GROUP BY；空库计数字段为 0，仅无来源标量用 null。
 */

/** KB 列表项：与 kore.knowledge_bases 行对齐。 */
export interface KnowledgeBaseSummary {
  id: string
  name: string
  description: string | null
  status: string
  createdAt: string
  updatedAt: string
}

/** 索引版本列表项：状态由 chunk 覆盖与文档齐备度派生，不编造构建耗时。 */
export interface IndexVersionSummary {
  id: string
  label: string
  createdAt: string
  documentCount: number
  chunkCount: number
  status: 'ready' | 'dirty' | 'failed'
}

/** 单 KB 统计：文档 / 片段 / 索引版本计数与状态分桶。 */
export interface KnowledgeBaseStats {
  kbId: string
  documentCount: number
  chunkCount: number
  indexVersionCount: number
  documents: { indexed: number; processing: number; failed: number; deleted: number }
  indexVersions: IndexVersionSummary[]
}

/** 聚合看板总览（GET /api/console/stats）。 */
export interface ConsoleStats {
  knowledgeBaseCount: number
  documentCount: number
  chunkCount: number
  indexVersionCount: number
  documents: { indexed: number; processing: number; failed: number }
  generatedAt: string
}

/** 文档列表项：chunkCount 为该文档当前活跃修订下的真实片段数。 */
export interface KnowledgeDocumentSummary {
  id: string
  knowledgeBaseId: string
  name: string
  ext: string | null
  status: string
  chunkCount: number
  createdAt: string
  updatedAt: string
}

/** POST /api/knowledge-bases 请求体。 */
export interface CreateKnowledgeBaseBody {
  name: string
  description?: string
}

/** PATCH /api/knowledge-bases/:kbId 请求体：允许改名与改描述。 */
export interface UpdateKnowledgeBaseBody {
  name?: string
  description?: string | null
}

/** POST /api/knowledge-bases/:kbId/documents 请求体：本期只登记元数据，文件内容不落盘、不解析。 */
export interface UploadDocumentBody {
  name: string
  sizeBytes: number
}

/** POST /api/knowledge-bases/:kbId/index-versions 请求体：触发索引构建；文档缺省取 KB 全部活跃文档。 */
export interface BuildIndexVersionBody {
  label?: string
  documentIds?: string[]
}

/** POST /api/knowledge-bases/:kbId/index-versions 响应体：构建端口回读的真实计数。 */
export interface IndexBuildResult {
  indexVersionId: string
  label: string
  documentCount: number
  chunkCount: number
  status: 'ready' | 'failed'
}

/** 回收站文档行：软删除后的文档，保留删除时间用于恢复。 */
export interface KnowledgeTrashDocument {
  id: string
  knowledgeBaseId: string
  name: string
  ext: string | null
  status: string
  chunkCount: number
  deletedAt: string
}

/** POST /api/knowledge-bases/:kbId/search 请求体：命中测试只读，不写入任何状态。 */
export interface KnowledgeSearchBody {
  query: string
  topK?: number
}

/** 命中测试结果：只含真实命中的片段与分数，未命中时 hits 为空数组。 */
export interface KnowledgeSearchHit {
  chunkId: string
  documentId: string
  documentName: string
  section: string | null
  page: number | null
  content: string
  bm25Score: number
}

export interface KnowledgeSearchResult {
  query: string
  hits: KnowledgeSearchHit[]
}
