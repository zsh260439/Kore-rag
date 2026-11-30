/**
 * 负责：召回层共享类型——候选（chunk 原始打分）、召回来源标记。
 * 不负责：运行逻辑；阶段间数据流转的类型契约在此定义。
 * 被谁调用：candidate-retrieval 全体阶段文件、evidence-gating 的候选消费方。
 */

import type { KnowledgeRetrievalSource } from '../contracts.js'

export type KnowledgeRetrievalCandidate = {
  chunkId: string
  documentId: string
  documentName: string
  content: string
  sequence: number | null
  sectionPath: string | null
  primaryTitle: string | null
  bm25Score: number | null
  vectorScore: number | null
  bm25Rank: number | null
  vectorRank: number | null
  matchedBy: KnowledgeRetrievalSource[]
}
