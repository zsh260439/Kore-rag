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
/**
 * 索引版本的构建参数快照。逐字段可空：一个版本可能混多个文档格式（解析器是文档级属性），
 * 也可能尚未写入向量。缺哪个就留 null 由 UI 显示「—」，不拿运行配置补齐。
 * 整份 manifest 为 null 表示该版本建于加列之前、从未写入快照。
 */
export interface IndexVersionManifest {
  parser: string | null
  chunkStrategy: string | null
  chunkSize: number | null
  chunkOverlap: number | null
  embeddingModel: string | null
  embeddingDimensions: number | null
  distanceMetric: string | null
}

export interface IndexVersionSummary {
  id: string
  label: string
  createdAt: string
  documentCount: number
  chunkCount: number
  status: 'ready' | 'dirty' | 'failed'
  manifest: IndexVersionManifest | null
}

/** 单 KB 统计：文档 / 片段 / 索引版本计数与状态分桶。 */
/** 分块字符数分布的一个区间；to 为 null 表示开口区间。 */
export interface ChunkSizeBucket {
  label: string
  from: number
  to: number | null
  count: number
}

/** 当前 manifest 下的分块字符数分布：没有片段时由接口返回 null，UI 显示「—」。 */
export interface ChunkSizeStats {
  count: number
  avg: number
  min: number
  max: number
  median: number
  buckets: ChunkSizeBucket[]
}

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
  /** 分块字符数分布；无片段为 null。 */
  chunkSize: ChunkSizeStats | null
  /** KB 当前索引版本指针；从未建过版本为 null。 */
  currentIndexVersionId: string | null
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

/** 文档列表项：计数均取「KB 当前索引版本 × 文档 active revision」这一份 manifest。 */
export interface KnowledgeDocumentSummary {
  id: string
  knowledgeBaseId: string
  name: string
  ext: string | null
  status: string
  chunkCount: number
  /** 该 manifest 下的字符数合计；0 片段为 null（没有内容不等于 0 字）。 */
  charCount: number | null
  /** 该 manifest 下的来源类型；0 片段或多来源混合为 null。 */
  sourceKind: string | null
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

/**
 * POST /api/knowledge-bases/:kbId/documents/upload?name=<urlencoded>：
 * 请求体是原始文件字节（application/octet-stream），服务端落盘后立即解析切块。
 */
export interface UploadDocumentResult {
  document: KnowledgeDocumentSummary
  indexing: {
    status: 'indexed' | 'failed'
    chunks: number
    /** 本次真正写入 embedding 的片段数；provider 不可用或未接入时为 0。 */
    embeddedChunks: number
    /** 向量未补齐时的原因；全部补齐为 null。 */
    embeddingError: string | null
    blockTypes: string[]
    sourceKind: string | null
    /** 失败原因；成功时为 null。 */
    reason: string | null
  }
}

/**
 * POST /api/knowledge-bases/:kbId/index-versions 请求体。
 * 不传 label：原地重建当前索引版本（可用 documentIds 只重建部分文档）。
 * 传 label：新建一个索引版本并整库重建，成功后切为当前版本；此时不接受 documentIds。
 */
export interface BuildIndexVersionBody {
  label?: string
  documentIds?: string[]
}

/** POST /api/knowledge-bases/:kbId/index-versions 响应体：构建端口回读的真实计数。 */
/** 重建失败的文档：已重试到上限仍未通过解析，片段沿用旧版本。 */
export interface IndexBuildFailure {
  documentId: string
  name: string
  reason: string
  /** 实际尝试次数（含首次）。 */
  attempts: number
}

export interface IndexBuildResult {
  indexVersionId: string
  label: string
  documentCount: number
  chunkCount: number
  /** ready=全部重建成功；partial=版本已建但部分文档沿用旧片段；failed=一条都没成功。 */
  status: 'ready' | 'partial' | 'failed'
  failedDocuments: IndexBuildFailure[]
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
  /** 是否走查询改写（与原项目 rewrite 开关一致）；缺省 true。 */
  rewrite?: boolean
}

/** 单条命中的分数明细：四路分数各自保留，UI 才能说明「为什么排在这」。 */
export interface KnowledgeSearchScoreDetail {
  bm25: number | null
  vector: number | null
  rrf: number
  ce: number | null
}

/** 命中测试结果：只含真实命中的片段与分数，未命中时 hits 为空数组。 */
export interface KnowledgeSearchHit {
  chunkId: string
  documentId: string
  documentName: string
  section: string | null
  page: number | null
  content: string
  /**
   * 综合排序分与四路明细：走完整检索管线（hitTest）时必填；
   * 旧的关键词通道暂不提供，保持可选以免破坏既有调用方。
   */
  score?: number
  scoreDetail?: KnowledgeSearchScoreDetail
  /** 关键词通道分数；走完整管线时若该条未被 BM25 命中则为 0。 */
  bm25Score: number
  sectionPath?: string | null
  primaryTitle?: string | null
  sequence?: number | null
  /** false 表示被低分阈值或上下文预算淘汰，仅用于展示，不参与答案。 */
  kept?: boolean
  dropReason?: 'low_score' | 'budget' | null
}

/** 命中测试漏斗：候选、召回、保留与丢弃的真实计数。 */
export interface KnowledgeSearchDebug {
  candidateCount: number
  recalled: number
  kept: number
  drops: { low_score: number; duplicate: number; budget: number }
  ms: number | null
}

export interface KnowledgeSearchResult {
  query: string
  hits: KnowledgeSearchHit[]
  /** 走完整管线时回填；关键词通道没有漏斗统计时为 null。 */
  debug?: KnowledgeSearchDebug | null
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
