import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import type {
  EvalDatasetVersionRow,
  EvalDocumentRow,
  EvalDocsResponse,
  ImportEvalCasesBody
} from '@kore/share-type'
import { iso, num, toDatasetVersionRow, type Row } from './eval-mappers.js'
import { EvalRepo } from './eval-repo.js'
import { EvalVersionNotFoundError, EvalVersions } from './eval-versions.js'

/** 数据集、用例导入与文档库；文档库直接读知识域表，不复制内容。 */
export class EvalCatalog extends EvalRepo {
  constructor(
    pool: Pool,
    schema: string,
    private readonly versions: EvalVersions
  ) {
    super(pool, schema)
  }

  async datasets(): Promise<EvalDatasetVersionRow[]> {
    const result = await this.pool.query(
      `SELECT * FROM ${this.table('eval_dataset_versions')} ORDER BY created_at DESC`
    )
    return (result.rows as Row[]).map(toDatasetVersionRow)
  }

  /**
   * 文档库：Demo 页头写「30 篇 · 1284 chunks · 索引 v7」，而知识域真实表当前是
   * 真实上传的文档与 chunk。这里只返回真实数据；indexLabel 取当前评测索引版本标签，
   * 不与知识域 chunk 数强行对齐。同一篇文档可能同时存在「带 .md」与「不带后缀」两条记录，
   * 按去掉扩展名的名称归并，避免列表出现重复行。
   */
  async docs(): Promise<EvalDocsResponse> {
    const [documents, chunks, index] = await Promise.all([
      this.pool.query(
        `SELECT min(d.id::text)::uuid AS id,
                regexp_replace(d.name, '\\.[a-z0-9]+$', '') AS base_name,
                max(d.ext) AS ext, max(d.status) AS status, max(d.updated_at) AS updated_at,
                count(c.id)::int AS chunk_count,
                coalesce(max(c.page), 0)::int AS page_count,
                count(DISTINCT c.section_path)::int AS section_count
           FROM ${this.table('knowledge_documents')} d
           LEFT JOIN ${this.table('knowledge_chunks')} c ON c.document_id = d.id
          WHERE d.deleted_at IS NULL
          GROUP BY regexp_replace(d.name, '\\.[a-z0-9]+$', '')
          ORDER BY base_name`
      ),
      this.pool.query(
        `SELECT count(c.id)::int AS c
           FROM ${this.table('knowledge_chunks')} c
           JOIN ${this.table('knowledge_documents')} d ON d.id = c.document_id
          WHERE d.deleted_at IS NULL`
      ),
      this.pool.query(
        `SELECT label FROM ${this.table('eval_index_versions')} WHERE is_current LIMIT 1`
      )
    ])
    const rows = (documents.rows as Row[]).map(
      (row): EvalDocumentRow => ({
        id: String(row.id),
        name: String(row.base_name),
        ext: row.ext === null ? null : String(row.ext),
        pageCount: num(row.page_count) > 0 ? num(row.page_count) : num(row.section_count),
        chunkCount: num(row.chunk_count),
        status: String(row.status),
        updatedAt: iso(row.updated_at)
      })
    )
    return {
      documents: rows,
      chunkCount: num((chunks.rows[0] as Row).c),
      indexLabel: index.rows.length === 0 ? null : String((index.rows[0] as Row).label),
      missingSourceCount: rows.filter((row) => row.ext === null).length
    }
  }

  async importCases(body: ImportEvalCasesBody): Promise<EvalDatasetVersionRow> {
    const label = await this.versions.nextLabelFor('eval_dataset_versions')
    const id = randomUUID()
    const counts = {
      fact: body.cases.filter((item) => item.kind === 'fact').length,
      multi: body.cases.filter((item) => item.kind === 'multi').length,
      refusal: body.cases.filter((item) => item.kind === 'refusal').length
    }
    await this.transaction(async (client) => {
      await client.query(
        `UPDATE ${this.table('eval_dataset_versions')} SET is_current = false WHERE is_current`
      )
      await client.query(
        `INSERT INTO ${this.table('eval_dataset_versions')}
           (id, label, name, case_count, fact_count, multi_count, refusal_count,
            source, gold_fact_count, judge_method, is_current)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'manual import',0,'manual',true)`,
        [id, label, body.name, body.cases.length, counts.fact, counts.multi, counts.refusal]
      )
      for (const [index, item] of body.cases.entries()) {
        await client.query(
          `INSERT INTO ${this.table('eval_cases')}
             (id, dataset_version_id, case_key, question, kind, answer, score, passed, why, evidence, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)`,
          [randomUUID(), id, item.key, item.question, item.kind, item.answer, item.score,
            item.passed, item.why, JSON.stringify(item.evidence), index]
        )
      }
    })
    const created = (await this.datasets()).find((row) => row.id === id)
    if (created === undefined) throw new EvalVersionNotFoundError('数据集版本不存在')
    return created
  }
}
