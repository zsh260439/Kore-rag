/**
 * 负责：参考/标准类片段的 SQL 召回与打分（evidence 词命中 + 文档角色两路查询）。
 * 不负责：是否该开参考召回（见 knowledge-retrieval.reference-evidence），也不做上下文组装。
 * 被谁调用：knowledge-retrieval.recall.stage。
 */

import { uniqueTrimmedStrings } from '../internal/dedupe.js'
import { escapeLikePattern } from '../internal/escape.js'
import { computeKnowledgeEvidenceScore } from '../evidence-gating/knowledge-evidence-planner.js'
import type { KnowledgeQueryPlan } from '../query-understanding/knowledge-query-plan.types.js'
import { normalizeMetadataNumber } from './knowledge-retrieval.candidates.js'
import type { RetrievalSqlScope, RetrievalSqlSource } from './knowledge-retrieval.context.stage.js'
import { getScopeObjectValues } from './knowledge-retrieval.plan-rules.js'
import { shouldUseReferenceRecall } from './knowledge-retrieval.reference-evidence.js'
import type { KnowledgeRetrievalCandidate } from './knowledge-retrieval.types.js'

// ===== 1. 常量与行类型 =====

const REFERENCE_RECALL_MAX_ROWS = 80
const REFERENCE_RECALL_MAX_CANDIDATES = 40
const REFERENCE_RECALL_MAX_TERMS = 24
const REFERENCE_ROLE_SCORE_WEIGHT = 12
const REFERENCE_EVIDENCE_MATCH_WEIGHT = 5

type ReferenceRecallRow = {
  chunkId: string
  documentId: string
  documentName: string | null
  sequence: number | null
  sectionPath: string | null
  primaryTitle: string | null
  content: string
  roleNameScore: string | number
  evidenceMatchCount: string | number
}

type ScoredReferenceRow = {
  row: ReferenceRecallRow
  evidenceScore: number
  sqlEvidenceMatchCount: number
  sqlRoleNameScore: number
  recallScore: number
}

// ===== 2. 召回 =====

export class RetrievalReferenceRecallStage {
  constructor(
    private readonly dataSource: RetrievalSqlSource,
    private readonly scope: RetrievalSqlScope & {
      documentIds: string[]
      knowledgeBaseIds: string[]
    } = {
      indexVersions: [],
      documentIds: [],
      knowledgeBaseIds: []
    }
  ) {}

  async recall(input: {
    knowledgeBaseId: string | undefined
    plan: KnowledgeQueryPlan
    limit: number
  }): Promise<KnowledgeRetrievalCandidate[]> {
    if (!shouldUseReferenceRecall(input.plan)) {
      return []
    }

    const terms = resolveReferenceTerms(input.plan)
    if (terms.length === 0) {
      return []
    }

    const likePatterns = terms.map((term) => `%${escapeLikePattern(term.toLowerCase())}%`)
    const rolePatterns = buildStrictReferenceRoleLikePatterns()
    const evidenceRows = await this.loadEvidenceRows({
      knowledgeBaseId: input.knowledgeBaseId,
      likePatterns,
      limit: input.limit
    })
    const roleRows = await this.loadRoleRows({
      knowledgeBaseId: input.knowledgeBaseId,
      likePatterns,
      rolePatterns,
      limit: input.limit
    })

    const scoredItems = scoreReferenceRows(
      mergeReferenceRecallRows(evidenceRows, roleRows),
      input.plan
    )
    return toReferenceCandidates(scoredItems, input.limit)
  }

  /** 只用 evidence 词匹配；覆盖「文档名没写 reference、正文却是支撑材料」的情况。 */
  private async loadEvidenceRows(input: {
    knowledgeBaseId: string | undefined
    likePatterns: string[]
    limit: number
  }): Promise<ReferenceRecallRow[]> {
    return await this.dataSource.query(
      `
        SELECT
          chunk.id AS "chunkId",
          chunk.document_id AS "documentId",
          chunk.document_name AS "documentName",
          chunk.sequence AS "sequence",
          chunk.section_path AS "sectionPath",
          chunk.primary_title AS "primaryTitle",
          chunk.content AS "content",
          0 AS "roleNameScore",
          (
            SELECT COUNT(*)
            FROM UNNEST($2::text[]) AS evidence_pattern
            WHERE
              LOWER(COALESCE(chunk.document_name, '')) LIKE evidence_pattern
              OR LOWER(COALESCE(chunk.primary_title, '')) LIKE evidence_pattern
              OR LOWER(COALESCE(chunk.section_path, '')) LIKE evidence_pattern
              OR LOWER(chunk.content) LIKE evidence_pattern
          ) AS "evidenceMatchCount"
        FROM knowledge_chunks AS chunk
        INNER JOIN knowledge_documents AS document ON document.id = chunk.document_id
        WHERE document.status = 'indexed'
          AND document.deleted_at IS NULL
          AND chunk.revision_id = document.active_revision_id
          AND (
            cardinality($1::uuid[]) = 0
            OR chunk.knowledge_base_id = ANY($1::uuid[])
          )
          AND (
            cardinality($4::uuid[]) = 0
            OR chunk.document_id = ANY($4::uuid[])
          )
          AND (
            cardinality($5::uuid[]) = 0
            OR chunk.index_version_id = ANY($5::uuid[])
          )
          AND (
            LOWER(COALESCE(chunk.document_name, '')) LIKE ANY($2::text[])
            OR LOWER(COALESCE(chunk.primary_title, '')) LIKE ANY($2::text[])
            OR LOWER(COALESCE(chunk.section_path, '')) LIKE ANY($2::text[])
            OR LOWER(chunk.content) LIKE ANY($2::text[])
          )
        ORDER BY chunk.created_at DESC, chunk.sequence ASC
        LIMIT $3
      `,
      [
        this.scope.knowledgeBaseIds.length > 0
          ? this.scope.knowledgeBaseIds
          : input.knowledgeBaseId === undefined ? [] : [input.knowledgeBaseId],
        input.likePatterns,
        Math.min(input.limit, REFERENCE_RECALL_MAX_ROWS),
        this.scope.documentIds,
        this.scope.indexVersions
      ]
    ) as ReferenceRecallRow[]
  }

  /** 文档名/标题/章节路径命中角色词（reference、规范、标准…）的片段优先。 */
  private async loadRoleRows(input: {
    knowledgeBaseId: string | undefined
    likePatterns: string[]
    rolePatterns: string[]
    limit: number
  }): Promise<ReferenceRecallRow[]> {
    return await this.dataSource.query(
      `
        SELECT
          chunk.id AS "chunkId",
          chunk.document_id AS "documentId",
          chunk.document_name AS "documentName",
          chunk.sequence AS "sequence",
          chunk.section_path AS "sectionPath",
          chunk.primary_title AS "primaryTitle",
          chunk.content AS "content",
          (
            CASE WHEN LOWER(COALESCE(chunk.document_name, '')) LIKE ANY($2::text[]) THEN 4 ELSE 0 END +
            CASE WHEN LOWER(COALESCE(chunk.primary_title, '')) LIKE ANY($2::text[]) THEN 3 ELSE 0 END +
            CASE WHEN LOWER(COALESCE(chunk.section_path, '')) LIKE ANY($2::text[]) THEN 2 ELSE 0 END
          ) AS "roleNameScore",
          (
            SELECT COUNT(*)
            FROM UNNEST($3::text[]) AS evidence_pattern
            WHERE
              LOWER(COALESCE(chunk.document_name, '')) LIKE evidence_pattern
              OR LOWER(COALESCE(chunk.primary_title, '')) LIKE evidence_pattern
              OR LOWER(COALESCE(chunk.section_path, '')) LIKE evidence_pattern
              OR LOWER(chunk.content) LIKE evidence_pattern
          ) AS "evidenceMatchCount"
        FROM knowledge_chunks AS chunk
        INNER JOIN knowledge_documents AS document ON document.id = chunk.document_id
        WHERE document.status = 'indexed'
          AND document.deleted_at IS NULL
          AND chunk.revision_id = document.active_revision_id
          AND (
            cardinality($1::uuid[]) = 0
            OR chunk.knowledge_base_id = ANY($1::uuid[])
          )
          AND (
            cardinality($5::uuid[]) = 0
            OR chunk.document_id = ANY($5::uuid[])
          )
          AND (
            cardinality($6::uuid[]) = 0
            OR chunk.index_version_id = ANY($6::uuid[])
          )
          AND (
            LOWER(COALESCE(chunk.document_name, '')) LIKE ANY($2::text[])
            OR LOWER(COALESCE(chunk.primary_title, '')) LIKE ANY($2::text[])
            OR LOWER(COALESCE(chunk.section_path, '')) LIKE ANY($2::text[])
          )
          AND (
            LOWER(COALESCE(chunk.document_name, '')) LIKE ANY($3::text[])
            OR LOWER(COALESCE(chunk.primary_title, '')) LIKE ANY($3::text[])
            OR LOWER(COALESCE(chunk.section_path, '')) LIKE ANY($3::text[])
            OR LOWER(chunk.content) LIKE ANY($3::text[])
          )
        ORDER BY "roleNameScore" DESC, "evidenceMatchCount" DESC, chunk.sequence ASC, chunk.created_at DESC
        LIMIT $4
      `,
      [
        this.scope.knowledgeBaseIds.length > 0
          ? this.scope.knowledgeBaseIds
          : input.knowledgeBaseId === undefined ? [] : [input.knowledgeBaseId],
        input.rolePatterns,
        input.likePatterns,
        Math.min(input.limit, REFERENCE_RECALL_MAX_ROWS),
        this.scope.documentIds,
        this.scope.indexVersions
      ]
    ) as ReferenceRecallRow[]
  }
}

// ===== 3. 词表与角色词 =====

function resolveReferenceTerms(plan: KnowledgeQueryPlan): string[] {
  return uniqueTrimmedStrings([
    ...getScopeObjectValues(plan),
    ...plan.evidencePlan.referenceTerms,
    ...plan.evidencePlan.evidenceTerms
  ]).slice(0, REFERENCE_RECALL_MAX_TERMS)
}

/** 这里只表达「支撑/标准类文档」的文件名或标题角色，不绑定任何评测集文件名。 */
function buildStrictReferenceRoleLikePatterns(): string[] {
  return [
    '%reference%',
    '%standard%',
    '%guideline%',
    '%specification%',
    '%spec%',
    '%pack%',
    '%规范%',
    '%标准%',
    '%指南%',
    '%参考%',
    '%支撑%'
  ]
}

// ===== 4. 打分与输出 =====

/** 召回分 = 证据分 + 证据命中数*5 + 角色分*12 + 首段加成；两者都没有的片段直接丢弃。 */
function scoreReferenceRows(
  rows: ReferenceRecallRow[],
  plan: KnowledgeQueryPlan
): ScoredReferenceRow[] {
  return rows
    .map((row) => {
      const evidenceScore = computeKnowledgeEvidenceScore(
        {
          documentName: row.documentName ?? '',
          primaryTitle: row.primaryTitle,
          sectionPath: row.sectionPath,
          content: row.content
        },
        plan.evidencePlan
      ).score
      const sqlEvidenceMatchCount = normalizeMetadataNumber(row.evidenceMatchCount) ?? 0
      const sqlRoleNameScore = normalizeMetadataNumber(row.roleNameScore) ?? 0
      const sequenceBoost = row.sequence === 0 ? 45 : row.sequence === 1 ? 10 : 0

      return {
        row,
        evidenceScore,
        sqlEvidenceMatchCount,
        sqlRoleNameScore,
        recallScore:
          evidenceScore +
          sqlEvidenceMatchCount * REFERENCE_EVIDENCE_MATCH_WEIGHT +
          sqlRoleNameScore * REFERENCE_ROLE_SCORE_WEIGHT +
          sequenceBoost
      }
    })
    .filter((item) =>
      item.recallScore > 0 &&
      (
        item.sqlRoleNameScore > 0 ||
        // 显式文档编号本身就是可靠的来源锚点，不要求业务文档名带 reference/spec 等角色词。
        (plan.scope.objects.length > 0 && item.sqlEvidenceMatchCount > 0)
      )
    )
    .sort((left, right) => right.recallScore - left.recallScore)
}

function mergeReferenceRecallRows(
  evidenceRows: ReferenceRecallRow[],
  roleRows: ReferenceRecallRow[]
): ReferenceRecallRow[] {
  const merged = new Map<string, ReferenceRecallRow>()

  for (const row of [...evidenceRows, ...roleRows]) {
    const current = merged.get(row.chunkId)
    if (!current) {
      merged.set(row.chunkId, row)
      continue
    }

    merged.set(row.chunkId, {
      ...current,
      roleNameScore: Math.max(
        normalizeMetadataNumber(current.roleNameScore) ?? 0,
        normalizeMetadataNumber(row.roleNameScore) ?? 0
      ),
      evidenceMatchCount: Math.max(
        normalizeMetadataNumber(current.evidenceMatchCount) ?? 0,
        normalizeMetadataNumber(row.evidenceMatchCount) ?? 0
      )
    })
  }

  return Array.from(merged.values())
}

/** 同一文档名只留一条，避免参考文档的兄弟片段占满候选。 */
function dedupeReferenceRecallItems(items: ScoredReferenceRow[]): ScoredReferenceRow[] {
  const seenDocumentNames = new Set<string>()
  const result: ScoredReferenceRow[] = []

  for (const item of items) {
    const documentName = item.row.documentName ?? ''
    const documentKey = documentName.trim().toLowerCase()
    if (documentKey && seenDocumentNames.has(documentKey)) {
      continue
    }

    if (documentKey) {
      seenDocumentNames.add(documentKey)
    }
    result.push(item)
  }

  return result
}

function toReferenceCandidates(
  items: ScoredReferenceRow[],
  limit: number
): KnowledgeRetrievalCandidate[] {
  return dedupeReferenceRecallItems(items)
    .slice(0, Math.min(limit, REFERENCE_RECALL_MAX_CANDIDATES))
    .map((item, index) => ({
      chunkId: item.row.chunkId,
      documentId: item.row.documentId,
      documentName: item.row.documentName ?? '',
      sequence: item.row.sequence,
      sectionPath: item.row.sectionPath,
      primaryTitle: item.row.primaryTitle,
      content: item.row.content,
      bm25Score: item.recallScore,
      vectorScore: null,
      bm25Rank: index + 1,
      vectorRank: null,
      matchedBy: ['bm25']
    }))
}
