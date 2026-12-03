/**
 * 负责：把当前 PG 检索端口接到原项目的完整 ExecutionStage——三路召回、二段 RRF、
 *       CE、上下文补位、覆盖率与门禁都在这里真实执行。
 * 不负责：固定计划/改写（见 retrieval.service）、数据库 schema（见 pg/*）。
 *
 * 生产入口只保留一个 run 固定计划；这里的“多查询域”仍属于同一次计划执行，
 * 不引入恢复轮次或 Agent 补证。
 */

import { Document } from '@langchain/core/documents'
import type { Pool } from 'pg'

import { RetrievalContextStage, type RetrievalSqlSource } from './pipeline/candidate-retrieval/knowledge-retrieval.context.stage.js'
import { RetrievalExecutionStage } from './pipeline/candidate-retrieval/knowledge-retrieval.execution.stage.js'
import { RetrievalRecallStage } from './pipeline/candidate-retrieval/knowledge-retrieval.recall.stage.js'
import type {
  KnowledgeBm25RecallPort,
  KnowledgeVectorStorePort
} from './pipeline/candidate-retrieval/knowledge-retrieval.recall.stage.js'
import { RetrievalReferenceRecallStage } from './pipeline/candidate-retrieval/knowledge-retrieval.reference-recall.stage.js'
import type { KnowledgeRetrievalCandidate } from './pipeline/candidate-retrieval/knowledge-retrieval.types.js'
import type { RetrievalPort } from './retrieval.types.js'

export type FullExecutionScope = {
  kbIds: string[]
  documentIds: string[]
  indexVersions: string[]
}

export function createFullExecutionStage(input: {
  port: RetrievalPort
  pool: Pool
  schema?: string
  scope: FullExecutionScope
}): RetrievalExecutionStage {
  const sqlSource = createRetrievalSqlSource(input.pool, input.schema)
  const reference = new RetrievalReferenceRecallStage(sqlSource, {
    documentIds: input.scope.documentIds,
    knowledgeBaseIds: input.scope.kbIds,
    indexVersions: input.scope.indexVersions
  })
  const context = new RetrievalContextStage(sqlSource, {
    indexVersions: input.scope.indexVersions
  })
  const recall = new RetrievalRecallStage(
    createBm25Port(input.port, input.scope),
    createVectorPort(input.port, input.scope),
    reference
  )

  return new RetrievalExecutionStage(recall, context)
}

function createBm25Port(
  port: RetrievalPort,
  scope: FullExecutionScope
): KnowledgeBm25RecallPort {
  return {
    async search(query, _knowledgeBaseId, limit): Promise<KnowledgeRetrievalCandidate[]> {
      const rows = await port.bm25({
        query,
        kbIds: scope.kbIds,
        documentIds: scope.documentIds,
        indexVersions: scope.indexVersions,
        limit
      })

      return rows.map((row, index) => ({
        chunkId: row.chunkId,
        documentId: row.documentId,
        documentName: row.documentName,
        content: row.content,
        sequence: row.sequence ?? null,
        sectionPath: row.section,
        primaryTitle: row.primaryTitle ?? null,
        bm25Score: row.bm25Score,
        vectorScore: null,
        bm25Rank: index + 1,
        vectorRank: null,
        matchedBy: ['bm25']
      }))
    }
  }
}

function createVectorPort(
  port: RetrievalPort,
  scope: FullExecutionScope
): KnowledgeVectorStorePort {
  return {
    async similaritySearchWithScore(
      query,
      limit,
      _knowledgeBaseId
    ): Promise<[Document, number][]> {
      const rows = await port.vector({
        query,
        kbIds: scope.kbIds,
        documentIds: scope.documentIds,
        indexVersions: scope.indexVersions,
        limit
      })

      return rows.map((row) => [
        new Document({
          id: row.chunkId,
          pageContent: row.content,
          metadata: {
            documentId: row.documentId,
            documentName: row.documentName,
            sequence: row.sequence ?? null,
            sectionPath: row.section,
            primaryTitle: row.primaryTitle ?? null
          }
        }),
        row.vectorDistance === null ? 0 : Math.max(0, 1 - row.vectorDistance)
      ])
    }
  }
}

function createRetrievalSqlSource(pool: Pool, schema?: string): RetrievalSqlSource {
  return {
    async query(sql: string, params: unknown[] = []): Promise<unknown[]> {
      const client = await pool.connect()
      try {
        if (schema !== undefined) {
          await client.query(`SET search_path TO ${schema}, public`)
        }
        const result = await client.query(sql, params)
        return result.rows
      } finally {
        client.release()
      }
    }
  }
}
