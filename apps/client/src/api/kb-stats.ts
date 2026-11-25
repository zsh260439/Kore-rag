import { resolveBaseUrl } from './chat-transport'

/** 对齐 C 分区 Console 聚合端点 GET /api/console/stats 响应契约。 */
export interface ConsoleDocStatus {
  indexed: number
  processing: number
  failed: number
}

export interface ConsoleStats {
  knowledgeBaseCount: number
  documentCount: number
  chunkCount: number
  indexVersionCount: number
  documents: ConsoleDocStatus
  generatedAt: string | null
}

export interface ConsoleStatsResult {
  ok: boolean
  stats: ConsoleStats | null
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

/** 拉取聚合看板统计；端点未就绪 / 不可达 / 空响应时 ok=false、stats=null，UI 按 null 显示「—」。 */
export async function fetchConsoleStats(baseUrl?: string): Promise<ConsoleStatsResult> {
  try {
    const response = await fetch(`${resolveBaseUrl(baseUrl)}/api/console/stats`)
    if (!response.ok) return { ok: false, stats: null }
    const raw = (await response.json()) as Record<string, unknown>
    if (!raw || raw.ok !== true) return { ok: false, stats: null }
    const docs = (raw.documents ?? {}) as Record<string, unknown>
    return {
      ok: true,
      stats: {
        knowledgeBaseCount: count(raw.knowledgeBaseCount),
        documentCount: count(raw.documentCount),
        chunkCount: count(raw.chunkCount),
        indexVersionCount: count(raw.indexVersionCount),
        documents: {
          indexed: count(docs.indexed),
          processing: count(docs.processing),
          failed: count(docs.failed)
        },
        generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : null
      }
    }
  } catch {
    return { ok: false, stats: null }
  }
}
