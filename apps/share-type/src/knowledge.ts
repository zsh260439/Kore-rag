/**
 * Console 知识库 / 文档 / 索引版本管理契约（02 §9 KB / 文档 / 索引版本行）。
 * 统计计数全部来自真实 kore 表 COUNT/GROUP BY；空库计数字段为 0，仅无来源标量用 null。
 */

/**
 * KB 列表项：id/name/description/status 对齐 kore.knowledge_bases 行；
 * updatedAt 是该 KB、其文档与索引版本三类活动时间的最大值（03 §4.1 KB-07）。
 */
export interface KnowledgeBaseSummary {
  id: string
  name: string
  description: string | null
  status: string
  createdAt: string
  updatedAt: string
  /** KB 当前生效的索引版本；尚未构建时为 null。 */
  currentIndexVersionId: string | null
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
  /** ready 文档在当前 manifest 下的平均分块数；无 ready 文档为 null（06 §4）。 */
  averageChunks: number | null
  /** ready active docs / active docs ×100；0 文档为 null（06 §4）。 */
  readyPercent: number | null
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

/** POST /api/knowledge-bases/:kbId/documents/:docId/chunks 请求体：游标分页。 */
export interface KnowledgeDocumentChunksBody {
  /** 上一页返回的 nextCursor；首页省略。 */
  cursor?: string | null
  limit?: number
}

/** 文档详情里的单个分块：token 数无真实来源时为 null，UI 显示「—」。 */
export interface KnowledgeDocumentChunk {
  id: string
  sequence: number
  page: number | null
  section: string | null
  primaryTitle: string | null
  blockTypes: string | null
  content: string
  charCount: number
  tokenCount: number | null
  contentHash: string | null
  sourceKind: string | null
}

/** 文档详情：当前 manifest 下的分块分页与文档元信息。 */
export interface KnowledgeDocumentChunks {
  document: KnowledgeDocumentSummary
  currentIndexVersionId: string | null
  chunks: KnowledgeDocumentChunk[]
  totalChunks: number
  nextCursor: string | null
  /** 按当前 manifest 顺序拼接的解析文本，供「原文档」视图只读预览。 */
  originalText: string
  documentFacts: {
    fileName: string
    fileType: string | null
    fileSizeBytes: number | null
    updatedAt: string
    contentHash: string | null
    /** 原文件是否已落盘；false 时只能看解析文本，不给出下载链接。 */
    fileAvailable: boolean
    /** 来源与所属：对齐 Demo 文档信息卡的「来源 / 所属」两行。 */
    sourceLabel: string
    knowledgeBaseName: string
  }
}

/** 结构感知切分配置：目标/最大/最小字符数与相邻块重叠。 */
export interface StructureAwareChunkConfig {
  targetChars: number
  maxChars: number
  minChars: number
  overlapChars: number
}

export const DEFAULT_STRUCTURE_AWARE_CHUNK_CONFIG: StructureAwareChunkConfig = {
  targetChars: 1400,
  maxChars: 1800,
  minChars: 600,
  overlapChars: 0
}