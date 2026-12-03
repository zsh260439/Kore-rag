/**
 * 负责：三路召回的基础执行——BM25、向量、参考文档，以及单查询域的 BM25+向量融合。
 * 不负责：候选上限策略（见 knowledge-retrieval.limits）与后续重排（见 execution.stage）。
 * 被谁调用：knowledge-retrieval.execution.stage。
 *
 * 适配：基准注入 Nest service，这里改为结构化端口，方法签名逐字一致。
 */

import type {
  KnowledgeQueryPlan,
  KnowledgeQueryRetrievalHints
} from '../query-understanding/knowledge-query-plan.types.js'
import { mergeKnowledgeRetrievalCandidates } from './knowledge-hybrid-ranker.js'
import {
  normalizeMetadataNumber,
  normalizeMetadataString
} from './knowledge-retrieval.candidates.js'
import type { RetrievalReferenceRecallStage } from './knowledge-retrieval.reference-recall.stage.js'
import type {
  QueryRecallDomain,
  QueryRecallResult
} from './knowledge-retrieval.run.types.js'
import type { KnowledgeRetrievalCandidate } from './knowledge-retrieval.types.js'

// ===== 0. 依赖端口 =====

/** 基准 KnowledgeBm25Service.search 的最小结构化端口。 */
export interface KnowledgeBm25RecallPort {
  search(
    query: string,
    knowledgeBaseId: string | undefined,
    limit: number
  ): Promise<KnowledgeRetrievalCandidate[]>
}

/** 基准 langchain Document 中本阶段实际读取的字段。 */
export interface KnowledgeVectorDocument {
  id?: string
  pageContent: string
  metadata: Record<string, unknown>
}

/** 基准 KnowledgeVectorStoreService.similaritySearchWithScore 的最小结构化端口。 */
export interface KnowledgeVectorStorePort {
  similaritySearchWithScore(
    query: string,
    limit: number,
    knowledgeBaseId?: string
  ): Promise<[KnowledgeVectorDocument, number][]>
}

// ===== 1. 基础召回 =====

export type BaseRecallResult = {
  bm25Candidates: KnowledgeRetrievalCandidate[]
  vectorCandidates: KnowledgeRetrievalCandidate[]
  referenceCandidates: KnowledgeRetrievalCandidate[]
}

export class RetrievalRecallStage {
  constructor(
    private readonly bm25: KnowledgeBm25RecallPort,
    private readonly vectorStore: KnowledgeVectorStorePort,
    private readonly reference: RetrievalReferenceRecallStage
  ) {}

  /** 基础召回和 reference 轻量通道并行执行，避免规则/标准类文档被邻近业务文档覆盖。 */
  async recallBase(input: {
    knowledgeBaseId: string | undefined
    plan: KnowledgeQueryPlan
    limit: number
  }): Promise<BaseRecallResult> {
    const [bm25Candidates, vectorCandidates, referenceCandidates] = await Promise.all([
      this.bm25.search(input.plan.bm25Query, input.knowledgeBaseId, input.limit),
      this.vectorRecall(input.plan.vectorQuery, input.knowledgeBaseId, input.limit),
      this.reference.recall({
        knowledgeBaseId: input.knowledgeBaseId,
        plan: input.plan,
        limit: input.limit
      })
    ])

    return { bm25Candidates, vectorCandidates, referenceCandidates }
  }

  // ===== 2. 单查询域召回 =====

  /** 参考通道单独入口：二段 RRF 需要参考候选与各查询域并行召回。 */
  async recallReference(input: {
    knowledgeBaseId: string | undefined
    plan: KnowledgeQueryPlan
    limit: number
  }): Promise<KnowledgeRetrievalCandidate[]> {
    return this.reference.recall(input)
  }

  async recallDomain(input: {
    knowledgeBaseId: string | undefined
    domain: QueryRecallDomain
    hints: KnowledgeQueryRetrievalHints
    limit: number
    rrfK?: number
  }): Promise<QueryRecallResult> {
    const [bm25Candidates, vectorCandidates] = await Promise.all([
      this.bm25.search(input.domain.bm25Query, input.knowledgeBaseId, input.limit),
      this.vectorRecall(input.domain.vectorQuery, input.knowledgeBaseId, input.limit)
    ])

    return {
      domain: input.domain,
      bm25Candidates,
      vectorCandidates,
      hits: mergeKnowledgeRetrievalCandidates(
        bm25Candidates,
        vectorCandidates,
        input.limit,
        {
          bm25Weight: input.hints.bm25Weight,
          vectorWeight: input.hints.vectorWeight,
          rrfK: input.rrfK
        }
      )
    }
  }

  // ===== 3. 向量通道 =====

  private async vectorRecall(
    query: string,
    knowledgeBaseId: string | undefined,
    limit: number
  ): Promise<KnowledgeRetrievalCandidate[]> {
    const result = await this.vectorStore.similaritySearchWithScore(
      query,
      limit,
      knowledgeBaseId
    )

    return result.map(([doc, score], index) => ({
      chunkId: doc.id ?? '',
      documentId: String(doc.metadata.documentId ?? ''),
      documentName: String(doc.metadata.documentName ?? ''),
      sequence: normalizeMetadataNumber(doc.metadata.sequence),
      sectionPath: normalizeMetadataString(doc.metadata.sectionPath ?? doc.metadata.sectionPaths),
      primaryTitle: normalizeMetadataString(doc.metadata.primaryTitle ?? doc.metadata.titles),
      content: doc.pageContent,
      bm25Score: null,
      vectorScore: Number((score * 100).toFixed(4)),
      bm25Rank: null,
      vectorRank: index + 1,
      matchedBy: ['vector']
    }))
  }
}
