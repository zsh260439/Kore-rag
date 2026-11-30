/** 链路追踪命中项在文档中的定位锚点：chunk 优先，page/section 兜底。 */
export interface ChunkFocus {
  chunkId: string
  page: number | null
  section: string | null
}

/** 从链路追踪跳转到知识库文档的目标。 */
export interface KnowledgeOpenTarget {
  kbId: string
  documentId: string
  chunkId?: string
  page?: number | null
  section?: string | null
}
