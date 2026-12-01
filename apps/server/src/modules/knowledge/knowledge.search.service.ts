/**
 * 负责：控制台命中测试（复用检索分区完整管线，缺省回退关键词通道）。
 * 不负责：文档 / 索引版本写操作与统计。
 * 被谁调用：knowledge.service（门面）。
 */
import type { Pool } from 'pg'
import type { RetrievalPort } from '../retrieval/retrieval.types.js'
import type { RetrievalService } from '../retrieval/retrieval.service.js'
import { HARD_LIMITS } from '../retrieval/retrieval.constants.js'
import type { KnowledgeSearchResult } from '@kore/share-type'
import type { SettingsReader } from './internal/knowledge.contracts.js'
import { IndexBuilderPendingError } from './internal/knowledge.errors.js'
import { assertKbExists, knowledgeTables, type KnowledgeTables } from './internal/knowledge.shared.js'

export interface KnowledgeSearchDeps {
  pool: Pool
  schema: string
  retrieval?: RetrievalPort
  hitTest?: Pick<RetrievalService, 'hitTest'>
  settings?: SettingsReader
}

export class KnowledgeSearchService {
  private readonly tables: KnowledgeTables

  constructor(private readonly deps: KnowledgeSearchDeps) {
    this.tables = knowledgeTables(deps.schema)
  }

  /**
   * 命中测试：只跑关键词通道，限定该 KB 最近索引版本与未删除文档。
   * 不写库、不改状态；无索引版本时返回空命中，不伪造分数。
   */
  async search(
    kbId: string,
    query: string,
    topK: number | undefined,
    rewrite = true
  ): Promise<KnowledgeSearchResult> {
    await assertKbExists(this.deps.pool, this.tables, kbId)
    if (this.deps.hitTest === undefined && this.deps.retrieval === undefined) {
      throw new IndexBuilderPendingError('检索端口未接入')
    }
    const limit = topK ?? (await this.previewTopK(kbId))
    const ivResult = await this.deps.pool.query(
      `SELECT COALESCE(
                (SELECT current_index_version_id FROM ${this.tables.kb} WHERE id = $1),
                (SELECT id FROM ${this.tables.iv}
                  WHERE knowledge_base_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)
              ) AS id`,
      [kbId]
    )
    const ivId = (ivResult.rows[0] as Record<string, unknown>).id
    if (ivId === null || ivId === undefined) return { query, hits: [], debug: null }
    const indexVersionId = String(ivId)

    if (this.deps.hitTest !== undefined) {
      const result = await this.deps.hitTest.hitTest({
        query,
        kbIds: [kbId],
        indexVersions: [indexVersionId],
        topK: limit,
        rewrite,
        // fixed-plan 的 rewrite 字段不参与执行；真正控制查询分析的是这个开关。
        config: { queryAnalysisEnabled: rewrite }
      })
      return {
        query,
        hits: result.candidates.map((candidate) => ({
          chunkId: candidate.chunkId,
          documentId: candidate.documentId,
          documentName: candidate.documentName,
          section: candidate.section,
          page: candidate.page,
          content: candidate.content,
          score: candidate.evidenceScore,
          scoreDetail: {
            bm25: candidate.bm25Score,
            vector: candidate.vectorScore,
            rrf: candidate.rrfScore,
            ce: candidate.ceScore
          },
          bm25Score: candidate.bm25Score ?? 0,
          sectionPath: candidate.section,
          kept: candidate.kept,
          dropReason: candidate.drop
        })),
        debug: {
          candidateCount: result.candidateCount,
          recalled: result.recalled,
          kept: result.kept,
          drops: result.drops,
          ms: result.ms
        }
      }
    }

    if (this.deps.retrieval === undefined) throw new IndexBuilderPendingError('检索端口未接入')
    const rows = await this.deps.retrieval.bm25({
      query,
      kbIds: [kbId],
      documentIds: [],
      indexVersions: [indexVersionId],
      limit
    })
    return {
      query,
      hits: rows.map((row) => ({
        chunkId: row.chunkId,
        documentId: row.documentId,
        documentName: row.documentName,
        section: row.section,
        page: row.page,
        content: row.content,
        bm25Score: row.bm25Score ?? 0
      })),
      debug: null
    }
  }

  /** 命中测试的默认条数取当前生效设置（retrieval.previewTopK）；未接设置端口时用 10。 */
  private async previewTopK(kbId: string): Promise<number> {
    if (this.deps.settings === undefined) return 10
    const { values } = await this.deps.settings.readState(kbId)
    const value = Number(values['retrieval.previewTopK'])
    return Number.isFinite(value) && value > 0
      ? Math.min(Math.floor(value), HARD_LIMITS.topK)
      : HARD_LIMITS.topK
  }
}
