import type { ConsoleStats } from '@kore/share-type'
import { getJson } from './http-get'

export interface ConsoleStatsResult {
  ok: boolean
  stats: ConsoleStats | null
}

/** 拉取聚合看板统计；端点不可达或字段不完整时 ok=false、stats=null，UI 显示「—」。 */
export async function fetchConsoleStats(baseUrl?: string): Promise<ConsoleStatsResult> {
  const raw = await getJson<Partial<ConsoleStats>>('/api/console/stats', baseUrl)
  if (raw === null) return { ok: false, stats: null }

  const { knowledgeBaseCount, documentCount, chunkCount, indexVersionCount, documents, generatedAt } = raw
  if (
    knowledgeBaseCount === undefined ||
    documentCount === undefined ||
    chunkCount === undefined ||
    indexVersionCount === undefined ||
    documents === undefined ||
    documents === null ||
    generatedAt === undefined ||
    ![knowledgeBaseCount, documentCount, chunkCount, indexVersionCount].every(Number.isFinite) ||
    ![documents.indexed, documents.processing, documents.failed].every(Number.isFinite)
  ) {
    return { ok: false, stats: null }
  }

  return {
    ok: true,
    stats: { knowledgeBaseCount, documentCount, chunkCount, indexVersionCount, documents, generatedAt },
  }
}
