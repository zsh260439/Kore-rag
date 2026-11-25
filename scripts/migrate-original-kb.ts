/**
 * 原项目真实知识库迁移脚本（A 分区任务二）：把本机 PG public 既有 Demo 语料只读迁移到独立 schema `kore`。
 *
 * 用法：
 *   node node_modules/tsx/dist/cli.mjs scripts/migrate-original-kb.ts
 *   KORE_PG_URL=... KORE_PROVIDER_ENV_FILE=<原项目 .env.local 绝对路径> node .../migrate-original-kb.ts
 *
 * 口径：
 *   - 只读 public：仅 SELECT，不增删改 public 任何行；迁移前后 public 行数由脚本核对并如实报告。
 *   - 只迁移活跃修订片段（chunk.revisionId = document.activeRevisionId）；陈旧修订保留在 public，不搬运。
 *   - 幂等：文档 / 修订 / 片段保留原 UUID 作为主键锚点，重复执行 ON CONFLICT DO UPDATE；
 *     源库已不存在的文档在 kore 侧 prune（片段 → 修订 → 文档）。
 *   - 真实文档名 / 章节 / 内容原样保留；原 KB 主键记入 tags，不覆盖 kore 固定锚点。
 *   - 向量：有真实 embedding provider 时由索引构建器按当前指纹全量重嵌；无密钥则 embedding 恒 NULL，
 *     向量通道诚实空返回，不编造向量。
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createPgPool } from '../apps/server/src/modules/retrieval/pg/pg-connection.js'

type Pool = ReturnType<typeof createPgPool>
import { pruneStaleRevisions } from '../apps/server/src/modules/retrieval/pg/prune-revisions.js'
import { createEmbeddingPort } from '../apps/server/src/modules/llm/embedding/create-embedding-port.js'
import { createIndexBuilder } from '../apps/server/src/modules/retrieval/pg/index-builder.js'
import {
  DEFAULT_PG_URL,
  KORE_INDEX_VERSION_ID,
  KORE_INDEX_LABEL,
  KORE_KB_ID,
  KORE_SCHEMA
} from '../apps/server/src/modules/retrieval/pg/kore-constants.js'

const SCHEMA_SQL = fileURLToPath(new URL('../apps/server/src/modules/retrieval/pg/schema.sql', import.meta.url))

interface SourceChunk {
  chunkId: string
  docId: string
  revisionId: string
  sourceKbId: string
  documentName: string
  ext: string
  sectionPath: string | null
  content: string
  sourceKind: string | null
  primaryTitle: string | null
  sequence: number
}

interface SourceDoc {
  docId: string
  name: string
  ext: string | null
  activeRevisionId: string
  sourceHash: string | null
  chunks: SourceChunk[]
}

export interface MigrationReport {
  publicBefore: { kb: number; documents: number; chunks: number }
  publicAfter: { kb: number; documents: number; chunks: number }
  sourceKb: { id: string; name: string }
  documents: number
  chunks: number
  prunedDocuments: number
  embedding: {
    provider: string
    fingerprint: string
    dimensions: number | null
    embedded: number
    skipped: number
    dimensionRecreated: boolean
  }
}

async function countPublic(pool: Pool) {
  const rows = await pool.query(
    `SELECT
       (SELECT count(*) FROM public.knowledge_bases)::int AS kb,
       (SELECT count(*) FROM public."knowledge_document")::int AS documents,
       (SELECT count(*) FROM public.knowledge_chunks)::int AS chunks`
  )
  return rows.rows[0] as { kb: number; documents: number; chunks: number }
}

async function loadSource(pool: Pool): Promise<{ kb: { id: string; name: string }; docs: SourceDoc[] }> {
  const kbRows = await pool.query(`SELECT id, name FROM public.knowledge_bases LIMIT 1`)
  const kb = kbRows.rows[0] as { id: string; name: string } | undefined
  if (!kb) throw new Error('public.knowledge_bases 无可用 KB 行，终止迁移（不写入 kore）')

  const chunkRows = await pool.query(
    `SELECT
       d.id AS "docId", d.name AS "docName", d."fileType" AS "fileType",
       d."activeRevisionId" AS "activeRevisionId", d."sourceHash" AS "sourceHash",
       c.id AS "chunkId", c."revisionId" AS "revisionId", c."knowledgeBaseId" AS "sourceKbId",
       c."documentName" AS "documentName", c."sectionPath" AS "sectionPath", c.content,
       c."sourceKind" AS "sourceKind", c."primaryTitle" AS "primaryTitle", c.sequence
      FROM public.knowledge_chunks c
      JOIN public."knowledge_document" d ON d.id = c."documentId"
     WHERE d.status = 'indexed' AND d."deletedAt" IS NULL
       AND c."revisionId" = d."activeRevisionId"
     ORDER BY d.name, c.sequence`
  )

  const byDoc = new Map<string, SourceDoc>()
  for (const row of chunkRows.rows) {
    const existing = byDoc.get(row.docId)
    const chunk: SourceChunk = {
      chunkId: row.chunkId,
      docId: row.docId,
      revisionId: row.revisionId,
      sourceKbId: row.sourceKbId,
      documentName: row.documentName,
      ext: row.fileType ?? 'md',
      sectionPath: row.sectionPath,
      content: row.content,
      sourceKind: row.sourceKind,
      primaryTitle: row.primaryTitle,
      sequence: Number(row.sequence)
    }
    if (existing) {
      existing.chunks.push(chunk)
    } else {
      byDoc.set(row.docId, {
        docId: row.docId,
        name: row.docName,
        ext: row.fileType,
        activeRevisionId: row.activeRevisionId,
        sourceHash: row.sourceHash,
        chunks: [chunk]
      })
    }
  }

  return { kb, docs: [...byDoc.values()] }
}

async function migrateDocs(pool: Pool, docs: SourceDoc[], sourceKbId: string): Promise<number> {
  let pruned = 0
  const sourceDocIds = docs.map((doc) => doc.docId)

  for (const doc of docs) {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(
        `INSERT INTO ${KORE_SCHEMA}.knowledge_documents
           (id, knowledge_base_id, name, ext, status, active_revision_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'indexed', NULL, now(), now())
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name, ext = EXCLUDED.ext, status = 'indexed',
           deleted_at = NULL, updated_at = now()`,
        [doc.docId, KORE_KB_ID, doc.name, doc.ext ?? 'md']
      )
      await client.query(
        `INSERT INTO ${KORE_SCHEMA}.knowledge_document_revisions
           (id, document_id, source_hash, chunk_count, created_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (id) DO UPDATE SET source_hash = EXCLUDED.source_hash, chunk_count = EXCLUDED.chunk_count`,
        [doc.activeRevisionId, doc.docId, doc.sourceHash, doc.chunks.length]
      )

      for (const chunk of doc.chunks) {
        const tags = JSON.stringify([
          'migrated-original',
          `original-kb:${sourceKbId}`,
          `original-doc:${chunk.docId}`,
          ...(chunk.primaryTitle ? [`primary-title:${chunk.primaryTitle}`] : [])
        ])
        await client.query(
          `INSERT INTO ${KORE_SCHEMA}.knowledge_chunks
             (id, document_id, revision_id, index_version_id, knowledge_base_id,
              document_name, ext, page, section_path, content, document_role, tags, embedding)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, $9, $10, $11, NULL)
           ON CONFLICT (id) DO UPDATE SET
             document_name = EXCLUDED.document_name, ext = EXCLUDED.ext,
             section_path = EXCLUDED.section_path, content = EXCLUDED.content,
             document_role = EXCLUDED.document_role, tags = EXCLUDED.tags`,
          [
            chunk.chunkId,
            chunk.docId,
            chunk.revisionId,
            KORE_INDEX_VERSION_ID,
            KORE_KB_ID,
            chunk.documentName,
            chunk.ext,
            chunk.sectionPath,
            chunk.content,
            chunk.sourceKind ?? 'spec',
            tags
          ]
        )
      }
      await pruneStaleRevisions(client, KORE_SCHEMA, doc.docId, doc.activeRevisionId)
      await client.query(
        `UPDATE ${KORE_SCHEMA}.knowledge_documents SET active_revision_id = $2, updated_at = now() WHERE id = $1`,
        [doc.docId, doc.activeRevisionId]
      )
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  if (sourceDocIds.length > 0) {
    const removed = await pool.query(
      `SELECT count(*)::int AS n FROM ${KORE_SCHEMA}.knowledge_documents
        WHERE knowledge_base_id = $1 AND id <> ALL($2::uuid[])`,
      [KORE_KB_ID, sourceDocIds]
    )
    pruned = Number(removed.rows[0].n)
    if (pruned > 0) {
      await pool.query(
        `DELETE FROM ${KORE_SCHEMA}.knowledge_chunks
          WHERE knowledge_base_id = $1 AND document_id <> ALL($2::uuid[])`,
        [KORE_KB_ID, sourceDocIds]
      )
      await pool.query(
        `UPDATE ${KORE_SCHEMA}.knowledge_documents SET active_revision_id = NULL
          WHERE knowledge_base_id = $1 AND id <> ALL($2::uuid[])`,
        [KORE_KB_ID, sourceDocIds]
      )
      await pool.query(
        `DELETE FROM ${KORE_SCHEMA}.knowledge_document_revisions
          WHERE document_id <> ALL($1::uuid[])`,
        [sourceDocIds]
      )
      await pool.query(
        `DELETE FROM ${KORE_SCHEMA}.knowledge_documents
          WHERE knowledge_base_id = $1 AND id <> ALL($2::uuid[])`,
        [KORE_KB_ID, sourceDocIds]
      )
    }
  }

  return pruned
}

export interface MigrationOptions {
  connectionString?: string
  /** 强制重嵌全部已迁移片段；默认仅补 embedding 为空的片段。 */
  forceEmbed?: boolean
}

/** 执行迁移：public 只读 → kore 写入 → 索引构建器补向量；返回统计报告供证据落盘。 */
export async function runOriginalKbMigration(options: MigrationOptions = {}): Promise<MigrationReport> {
  const connectionString = options.connectionString ?? process.env.KORE_PG_URL ?? DEFAULT_PG_URL
  const pool = createPgPool(connectionString)
  const publicBefore = await countPublic(pool)

  try {
    await pool.query(readFileSync(SCHEMA_SQL, 'utf8'))

    const { kb, docs } = await loadSource(pool)
    await pool.query(
      `INSERT INTO ${KORE_SCHEMA}.knowledge_bases (id, name, status)
       VALUES ($1, $2, 'active')
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, updated_at = now()`,
      [KORE_KB_ID, kb.name]
    )
    await pool.query(
      `INSERT INTO ${KORE_SCHEMA}.index_versions (id, knowledge_base_id, label)
       VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET label = EXCLUDED.label`,
      [KORE_INDEX_VERSION_ID, KORE_KB_ID, KORE_INDEX_LABEL]
    )

    const prunedDocuments = await migrateDocs(pool, docs, kb.id)

    const embeddingPort = createEmbeddingPort()
    const indexBuilder = createIndexBuilder({ pool, schema: KORE_SCHEMA, port: embeddingPort })
    const indexResult = await indexBuilder.buildKnowledgeIndex({
      kbId: KORE_KB_ID,
      indexVersionId: KORE_INDEX_VERSION_ID,
      force: options.forceEmbed ?? true
    })

    const publicAfter = await countPublic(pool)
    const koreCounts = await pool.query(
      `SELECT
         (SELECT count(*) FROM ${KORE_SCHEMA}.knowledge_documents)::int AS documents,
         (SELECT count(*) FROM ${KORE_SCHEMA}.knowledge_chunks)::int AS chunks`
    )

    return {
      publicBefore,
      publicAfter,
      sourceKb: { id: kb.id, name: kb.name },
      documents: Number(koreCounts.rows[0].documents),
      chunks: Number(koreCounts.rows[0].chunks),
      prunedDocuments,
      embedding: {
        provider: indexResult.provider,
        fingerprint: indexResult.fingerprint,
        dimensions: indexResult.dimensions,
        embedded: indexResult.embedded,
        skipped: indexResult.skipped,
        dimensionRecreated: indexResult.dimensionRecreated
      }
    }
  } finally {
    await pool.end()
  }
}

async function main(): Promise<void> {
  const report = await runOriginalKbMigration()
  console.log('[migrate-original-kb] 迁移完成')
  console.log(`  public 迁移前：KB=${report.publicBefore.kb} 文档=${report.publicBefore.documents} 片段=${report.publicBefore.chunks}`)
  console.log(`  public 迁移后：KB=${report.publicAfter.kb} 文档=${report.publicAfter.documents} 片段=${report.publicAfter.chunks}`)
  const publicIntact =
    report.publicBefore.kb === report.publicAfter.kb &&
    report.publicBefore.documents === report.publicAfter.documents &&
    report.publicBefore.chunks === report.publicAfter.chunks
  console.log(`  public 只读核对：${publicIntact ? '一致（未破坏原数据）' : '不一致！需核查'}`)
  console.log(`  源 KB：${report.sourceKb.name}（原主键已记入 tags，日志不回传）`)
  console.log(`  kore 文档=${report.documents} 片段=${report.chunks}，prune 旧文档=${report.prunedDocuments}`)
  console.log(`  embedding：provider=${report.embedding.provider} 指纹=${report.embedding.fingerprint} 维度=${report.embedding.dimensions}`)
  console.log(`  写入向量=${report.embedding.embedded} 跳过=${report.embedding.skipped} 维度重建=${report.embedding.dimensionRecreated}`)
  if (!publicIntact) process.exitCode = 1
}

const invokedDirectly = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]

if (invokedDirectly) {
  main().catch((error) => {
    console.error('[migrate-original-kb] 迁移失败:', error)
    process.exitCode = 1
  })
}
