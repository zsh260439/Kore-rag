/**
 * 负责：Cross-Encoder 重排的启用判断与打分获取。
 * 不负责：召回、融合排序、证据门禁。
 * 被谁调用：candidate-retrieval 的 recall / execution 阶段。
 *
 * 两条硬约束（历史踩坑）：
 * 1. CE 分只用来「排序」，绝不用来「删除候选」。曾经按 topScore×0.15 做相对地板过滤，
 *    模型打分偏保守时会把真正含答案的块整条删掉，用户看到的是「证据不足」。
 * 2. CE 是可选增强：任一 batch 失败都不允许让整轮打分作废，能拿到多少算多少，
 *    拿不到分数的块退回本地确定性排序。
 */

import type { KnowledgeSearchHit } from '../contracts.js'

import type {
  KnowledgeQueryComplexity,
  KnowledgeQueryPlan
} from '../query-understanding/knowledge-query-plan.types.js'
type CeRerankResponse = {
  results?: Array<{
    index?: number
    relevance_score?: number
  }>
}

const CE_RERANK_COMPLEXITIES = new Set<KnowledgeQueryComplexity>([
  'multi_fact',
  'reference_required',
  'high_constraint'
])

const CE_MAX_DOCUMENTS_PER_REQUEST = 80

/** CE 只在「值得为排序多花一次模型调用」的查询上启用：复杂题或带结构化编号。 */
export function shouldApplyCeRerank(plan: KnowledgeQueryPlan): boolean {
  return CE_RERANK_COMPLEXITIES.has(plan.evidencePlan.complexity) ||
    plan.evidencePlan.identifiers.length > 0
}

export async function fetchCeRerankScores(
  hits: KnowledgeSearchHit[],
  query: string,
  signal?: AbortSignal
): Promise<Map<string, number> | null> {
  if (hits.length === 0) {
    return new Map()
  }

  const baseUrl = process.env.RERANK_BASE_URL
  const apiKey = process.env.RERANK_API_KEY
  const model = process.env.RERANK_MODEL
  if (!baseUrl || !apiKey || !model) {
    return null
  }

  const batches: KnowledgeSearchHit[][] = []
  for (let index = 0; index < hits.length; index += CE_MAX_DOCUMENTS_PER_REQUEST) {
    batches.push(hits.slice(index, index + CE_MAX_DOCUMENTS_PER_REQUEST))
  }

  const settled = await Promise.allSettled(
    batches.map((batch) => requestCeBatch(baseUrl, apiKey, model, query, batch, signal))
  )
  const scoreMap = new Map<string, number>()

  for (const item of settled) {
    if (item.status === 'rejected') {
      const message = item.reason instanceof Error ? item.reason.message : 'unknown error'
      console.warn(`[CeRerank] request failed: ${message}`)
      continue
    }

    const batchResult = item.value
    if (!batchResult) {
      continue
    }

    for (const result of batchResult.results) {
      const hit = batchResult.batch[result.index]
      if (hit) {
        scoreMap.set(hit.chunkId, result.score)
      }
    }
  }

  // 一个分数都没拿到等于 CE 不可用；只要有部分分数就交给排序层用，未打分的块走本地信号。
  return scoreMap.size > 0 ? scoreMap : null
}

async function requestCeBatch(
  baseUrl: string,
  apiKey: string,
  model: string,
  query: string,
  batch: KnowledgeSearchHit[],
  signal?: AbortSignal
): Promise<{
  batch: KnowledgeSearchHit[]
  results: Array<{ index: number; score: number }>
} | null> {
  const response = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      query,
      documents: batch.map(buildCeDocument)
    }),
    signal
  })

  if (!response.ok) {
    console.warn(`[CeRerank] HTTP ${response.status}`)
    return null
  }

  const payload = await response.json() as CeRerankResponse
  if (!Array.isArray(payload.results)) {
    return null
  }

  const seenIndexes = new Set<number>()
  const results: Array<{ index: number; score: number }> = []
  for (const item of payload.results) {
    if (
      !Number.isInteger(item.index) ||
      item.index === undefined ||
      item.index < 0 ||
      item.index >= batch.length ||
      typeof item.relevance_score !== 'number' ||
      !Number.isFinite(item.relevance_score) ||
      seenIndexes.has(item.index)
    ) {
      continue
    }

    seenIndexes.add(item.index)
    results.push({ index: item.index, score: item.relevance_score })
  }

  return results.length > 0 ? { batch, results } : null
}

function buildCeDocument(hit: KnowledgeSearchHit): string {
  return [
    `documentName: ${hit.documentName}`,
    hit.primaryTitle ? `primaryTitle: ${hit.primaryTitle}` : '',
    hit.sectionPath ? `sectionPath: ${hit.sectionPath}` : '',
    `content: ${hit.content}`
  ].filter(Boolean).join('\n')
}
