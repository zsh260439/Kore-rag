/**
 * 负责：上下文组装的 IO 与补位——同文档兄弟片段加载、证据扩张、字段槽位补覆盖、Agent 候选拼装。
 * 不负责：选段与覆盖率的算法（见 context-select / coverage / scope-selection）。
 * 被谁调用：knowledge-retrieval.execution.stage / expansion.stage。
 *
 * 适配：基准注入 Nest service，这里改为结构化端口，签名逐字一致（DataSource 保留 typeorm 原样）。
 */

import type { KnowledgeSearchHit } from '../contracts.js'
import { uniqueTrimmedStrings } from '../internal/dedupe.js'
import type { KnowledgeQueryPlan } from '../query-understanding/knowledge-query-plan.types.js'
import { buildAgentCandidatePool } from './knowledge-retrieval.candidate-pool.js'
import {
  pickBestQueryRelevantSibling,
  pickBestUncoveredEvidenceSibling,
  requiresCompleteTaskContext,
  resolveContextSeedDocumentLimit,
  selectDiverseContextHits
} from './knowledge-retrieval.context-select.js'
import {
  collectCoveredFieldSlots,
  computeScopedEvidenceCoverage,
  findFieldSlotReplaceIndex
} from './knowledge-retrieval.coverage.js'
import {
  attachEvidenceScore,
  markEvidenceExpansionHit
} from './knowledge-retrieval.evidence-score.js'
import type { RetrievalExecutionResult } from './knowledge-retrieval.run.types.js'
import { hitMatchesScopeObject, filterHitsForScope } from './knowledge-retrieval.scope-match.js'
import { selectBestFieldSlotCandidate } from './knowledge-retrieval.scope-selection.js'

type SiblingChunkRow = {
  chunkId: string
  documentId: string
  documentName: string
  sequence: number | null
  sectionPath: string | null
  primaryTitle: string | null
  content: string
}

/** 只依赖 query 的最小 SQL 源；生产用 pg Pool 适配，测试可用 DataSource。 */
export interface RetrievalSqlSource {
  query(sql: string, params?: unknown[]): Promise<unknown[]>
}

export type RetrievalSqlScope = {
  /** 当前 run 绑定的索引版本；为空时保持基准的「只按 active revision」行为。 */
  indexVersions: string[]
}

export class RetrievalContextStage {
  constructor(
    private readonly dataSource: RetrievalSqlSource,
    private readonly scope: RetrievalSqlScope = { indexVersions: [] }
  ) {}

  // ===== 1. 上下文组装 =====

  /** 先做多样性选段，不够再按文档补兄弟片段；任务型问题必须补齐上下文。 */
  async assembleEvidenceContext(
    hits: KnowledgeSearchHit[],
    plan: KnowledgeQueryPlan
  ): Promise<KnowledgeSearchHit[]> {
    const selected = selectDiverseContextHits(
      hits,
      plan.evidencePlan.targetTopK,
      resolveContextSeedDocumentLimit(plan)
    )
    const needsCompleteContext = requiresCompleteTaskContext(plan)
    if (this.isContextComplete(selected, plan, needsCompleteContext)) {
      return selected
    }

    return this.expandWithSiblings(selected, plan, needsCompleteContext)
  }

  private isContextComplete(
    selected: KnowledgeSearchHit[],
    plan: KnowledgeQueryPlan,
    needsCompleteContext: boolean
  ): boolean {
    if (selected.length === 0 || selected.length >= plan.evidencePlan.maxTopK) {
      return true
    }

    if (needsCompleteContext) {
      return false
    }

    return computeScopedEvidenceCoverage(selected, plan) >= plan.evidencePlan.requiredCoverage
  }

  private async expandWithSiblings(
    selected: KnowledgeSearchHit[],
    plan: KnowledgeQueryPlan,
    needsCompleteContext: boolean
  ): Promise<KnowledgeSearchHit[]> {
    const expanded = [...selected]
    const seenChunkIds = new Set(expanded.map((hit) => hit.chunkId))
    const documentIds = uniqueTrimmedStrings(selected.map((hit) => hit.documentId))

    for (const documentId of documentIds) {
      if (expanded.length >= plan.evidencePlan.maxTopK) {
        break
      }

      const siblingPool = (await this.loadSiblingEvidenceChunks(documentId, seenChunkIds))
        .map((hit) => attachEvidenceScore(hit, plan))

      const maxSiblingPicks = needsCompleteContext ? plan.evidencePlan.maxTopK : 3
      for (let pickedCount = 0; pickedCount < maxSiblingPicks; pickedCount += 1) {
        if (expanded.length >= plan.evidencePlan.maxTopK) {
          break
        }

        const nextSibling =
          pickBestUncoveredEvidenceSibling(siblingPool, expanded, plan) ??
          pickBestQueryRelevantSibling(siblingPool, expanded, plan)
        if (!nextSibling) {
          break
        }

        expanded.push(markEvidenceExpansionHit(nextSibling))
        seenChunkIds.add(nextSibling.chunkId)

        const coverage = computeScopedEvidenceCoverage(expanded, plan)
        if (!needsCompleteContext && coverage >= plan.evidencePlan.requiredCoverage) {
          return expanded
        }
      }
    }

    return expanded
  }

  // ===== 2. 字段槽位补覆盖 =====

  /** 缺哪个字段槽位就补一个片段；名额满时换掉覆盖已满、证据分最低的片段。 */
  async ensureFieldSlotCoverage(
    selectedHits: KnowledgeSearchHit[],
    rankedCandidates: KnowledgeSearchHit[],
    plan: KnowledgeQueryPlan
  ): Promise<KnowledgeSearchHit[]> {
    const requiredSlots = plan.evidencePlan.fieldSlots
    if (requiredSlots.length === 0 || selectedHits.length === 0) {
      return selectedHits
    }

    const selected = [...selectedHits]
    const selectedChunkIds = new Set(selected.map((hit) => hit.chunkId))
    const scopeObjects = plan.scope.objects.map((object) => object.value)
    const coveredSlots = collectCoveredFieldSlots(filterHitsForScope(selected, scopeObjects), plan)

    for (const slot of requiredSlots) {
      if (coveredSlots.has(slot)) {
        continue
      }

      const candidate = await this.findBestFieldSlotCandidate({
        slot,
        selected,
        selectedChunkIds,
        rankedCandidates,
        coveredSlots,
        scopeObjects,
        plan
      })
      if (!candidate) {
        continue
      }

      if (selected.length < plan.evidencePlan.maxTopK) {
        selected.push(candidate.hit)
        selectedChunkIds.add(candidate.hit.chunkId)
        for (const matchedSlot of candidate.slots) {
          coveredSlots.add(matchedSlot)
        }
        continue
      }

      const replaceIndex = findFieldSlotReplaceIndex(selected, coveredSlots, plan)
      if (replaceIndex < 0) {
        continue
      }

      selectedChunkIds.delete(selected[replaceIndex].chunkId)
      selected[replaceIndex] = candidate.hit
      selectedChunkIds.add(candidate.hit.chunkId)
      for (const matchedSlot of candidate.slots) {
        coveredSlots.add(matchedSlot)
      }
    }

    return selected
  }

  private async findBestFieldSlotCandidate(input: {
    slot: string
    selected: KnowledgeSearchHit[]
    selectedChunkIds: Set<string>
    rankedCandidates: KnowledgeSearchHit[]
    coveredSlots: Set<string>
    scopeObjects: string[]
    plan: KnowledgeQueryPlan
  }): Promise<{ hit: KnowledgeSearchHit; slots: string[] } | null> {
    const rankedPool = input.rankedCandidates
      .filter((hit) => !input.selectedChunkIds.has(hit.chunkId))
      .filter((hit) => input.scopeObjects.length === 0 ||
        input.scopeObjects.some((object) => hitMatchesScopeObject(hit, object)))

    const siblingPool = await this.loadFieldSlotSiblingCandidates(
      input.selected,
      input.selectedChunkIds,
      input.scopeObjects
    )

    return selectBestFieldSlotCandidate(
      [...rankedPool, ...siblingPool],
      input.slot,
      input.coveredSlots,
      input.plan
    )
  }

  private async loadFieldSlotSiblingCandidates(
    selectedHits: KnowledgeSearchHit[],
    selectedChunkIds: Set<string>,
    scopeObjects: string[]
  ): Promise<KnowledgeSearchHit[]> {
    if (scopeObjects.length === 0) {
      return []
    }

    const documentIds = uniqueTrimmedStrings(
      selectedHits
        .filter((hit) => scopeObjects.some((object) => hitMatchesScopeObject(hit, object)))
        .map((hit) => hit.documentId)
    )
    const siblings: KnowledgeSearchHit[] = []
    for (const documentId of documentIds) {
      siblings.push(...await this.loadSiblingEvidenceChunks(documentId, selectedChunkIds))
    }

    return siblings
  }

  // ===== 3. 兄弟片段加载 =====

  /** 只取已索引且与文档当前生效版本一致的片段。 */
  private async loadSiblingEvidenceChunks(
    documentId: string,
    excludedChunkIds: Set<string>
  ): Promise<KnowledgeSearchHit[]> {
    const rows = await this.dataSource.query(
      `
        SELECT
          chunk.id AS "chunkId",
          chunk.document_id AS "documentId",
          chunk.document_name AS "documentName",
          chunk.sequence AS "sequence",
          chunk.section_path AS "sectionPath",
          chunk.primary_title AS "primaryTitle",
          chunk.content AS "content"
        FROM knowledge_chunks AS chunk
        INNER JOIN knowledge_documents AS document ON document.id = chunk.document_id
        WHERE chunk.document_id = $1::uuid
          AND document.status = 'indexed'
          AND document.deleted_at IS NULL
          AND chunk.revision_id = document.active_revision_id
          AND (
            cardinality($2::uuid[]) = 0
            OR chunk.index_version_id = ANY($2::uuid[])
          )
        ORDER BY chunk.sequence ASC
      `,
      [documentId, this.scope.indexVersions]
    ) as SiblingChunkRow[]

    return rows
      .filter((row) => !excludedChunkIds.has(row.chunkId))
      .map((row) => ({
        chunkId: row.chunkId,
        documentId: row.documentId,
        documentName: row.documentName,
        sequence: row.sequence,
        sectionPath: row.sectionPath,
        primaryTitle: row.primaryTitle,
        content: row.content,
        score: 0,
        scoreDetail: {
          matchedBy: [],
          bm25Score: null,
          vectorScore: null,
          fusedScore: 0
        }
      }))
  }

  // ===== 4. Agent 候选 =====

  async buildAgentCandidateHits(
    result: RetrievalExecutionResult,
    plan: KnowledgeQueryPlan
  ): Promise<KnowledgeSearchHit[]> {
    return buildAgentCandidatePool({
      result,
      plan,
      loadSiblings: (documentId, excludedChunkIds) =>
        this.loadSiblingEvidenceChunks(documentId, excludedChunkIds)
    })
  }
}
