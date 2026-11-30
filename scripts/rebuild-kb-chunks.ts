/**
 * 知识库结构重建（集成侧）：把 kore schema 现有文档按基准解析 / 切块管线重新切片并落库。
 *
 * 用法：
 *   node node_modules/tsx/dist/cli.mjs scripts/rebuild-kb-chunks.ts            # 全部文档
 *   node node_modules/tsx/dist/cli.mjs scripts/rebuild-kb-chunks.ts --limit 1  # 只跑 1 篇（预演）
 *   node node_modules/tsx/dist/cli.mjs scripts/rebuild-kb-chunks.ts --kb <uuid>
 *
 * 口径：
 *   - 只读 knowledge_documents.source_path，按扩展名走 parseKnowledgeDocument（txt/md/docx/pdf）。
 *   - 切块走 buildChunksFromBlocks（章节优先 + 长度兜底），默认配置与基准一致：1400/1800/600/0。
 *   - 每篇新写一条 revision，事务内写 chunks 并切换 active_revision_id；旧 revision 片段随后删除。
 *   - 只有整篇解析成功才写库；失败文档保留原样并如实报告，不写半套 chunk。
 *   - 不清空表、不碰 public schema、不改 KB 指针；索引版本沿用文档当前绑定版本。
 */
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createPgPool } from '../apps/server/src/modules/retrieval/pg/pg-connection.js'
import { createEmbeddingPort } from '../apps/server/src/modules/llm/embedding/create-embedding-port.js'
import { createIndexBuilder } from '../apps/server/src/modules/retrieval/pg/index-builder.js'
import { DEFAULT_PG_URL, KORE_SCHEMA } from '../apps/server/src/modules/retrieval/pg/kore-constants.js'
import {
  buildChunksFromBlocks,
  buildKnowledgeChunkSearchableFields,
  createKnowledgeChunkHash,
  hashFile,
  normalizeChunkConfig,
  parseKnowledgeDocument
} from '../apps/server/src/modules/knowledge/ingestion/index.js'
import {
  createEnvReader,
  createOcrImageHandler,
  resolvePdfParseContext
} from '../apps/server/src/modules/knowledge/ingestion/knowledge-ingestion-config.js'
import { KnowledgePdfParserService } from '../apps/server/src/modules/knowledge/ingestion/knowledge-pdf-parser.service.js'
import type { ParseKnowledgeDocumentOptions } from '../apps/server/src/modules/knowledge/ingestion/index.js'

type Pool = ReturnType<typeof createPgPool>

interface SourceDocument {
  id: string
  knowledgeBaseId: string
  name: string
  ext: string | null
  sourcePath: string | null
  activeRevisionId: string | null
}

interface DocumentReport {
  id: string
  name: string
  ext: string | null
  status: 'rebuilt' | 'failed' | 'skipped'
  chunks: number
  previousChunks: number
  blockTypes: string[]
  sourceKind: string | null
  reason?: string
}

export interface RebuildReport {
  schema: string
  documents: number
  rebuilt: number
  failed: number
  skipped: number
  chunksBefore: number
  chunksAfter: number
  embedding: {
    provider: string
    fingerprint: string
    dimensions: number | null
    embedded: number
    skipped: number
  }
  items: DocumentReport[]
}

export interface RebuildOptions {
  connectionString?: string
  schema?: string
  /** 只重建指定 KB；缺省为全部活跃 KB。 */
  kbId?: string
  /** 只处理前 N 篇（预演用），按文档名排序。 */
  limit?: number
  /** 重建后是否补向量；默认 true。 */
  embed?: boolean
  /** 只用原生文本层解析 PDF（跳过 MinerU）；预演 / 无 MinerU 凭据时使用。 */
  nativePdfOnly?: boolean
}

const SCHEMA_SQL = fileURLToPath(
  new URL('../apps/server/src/modules/retrieval/pg/schema.sql', import.meta.url)
)

/** 单篇：解析 → 切块 → 事务写 revision + chunks → 切指针 → 删旧片段。 */
async function rebuildDocument(
  pool: Pool,
  schema: string,
  document: SourceDocument,
  indexVersionId: string,
  fingerprint: string,
  parseOptions: ParseKnowledgeDocumentOptions
): Promise<DocumentReport> {
  const base: DocumentReport = {
    id: document.id,
    name: document.name,
    ext: document.ext,
    status: 'skipped',
    chunks: 0,
    previousChunks: 0,
    blockTypes: [],
    sourceKind: null
  }

  const previous = await pool.query(
    `SELECT count(*)::int AS n FROM ${schema}.knowledge_chunks WHERE document_id = $1`,
    [document.id]
  )
  base.previousChunks = Number(previous.rows[0].n)

  if (!document.sourcePath) {
    return { ...base, status: 'failed', reason: 'source_path 为空，无法重解析' }
  }

  let parsed
  try {
    parsed = await parseKnowledgeDocument(document.sourcePath, parseOptions)
  } catch (error) {
    return {
      ...base,
      status: 'failed',
      reason: error instanceof Error ? error.message : String(error)
    }
  }

  const config = normalizeChunkConfig(null)
  const drafts = buildChunksFromBlocks(parsed.blocks, config)
  if (drafts.length === 0) {
    const detail = parsed.ocr?.message ?? parsed.ocr?.status ?? 'no-ocr'
    return {
      ...base,
      status: 'failed',
      sourceKind: parsed.sourceKind,
      reason: `解析结果没有可索引内容（${parsed.sourceKind}/${detail}）`
    }
  }

  const sourceHash = await hashFile(document.sourcePath)
  const revisionId = randomUUID()
  const searchFields = buildKnowledgeChunkSearchableFields(
    { knowledgeBaseId: document.knowledgeBaseId, name: document.name },
    parsed,
    parsed.blocks
  )

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(
      `INSERT INTO ${schema}.knowledge_document_revisions
         (id, document_id, source_hash, chunk_count)
       VALUES ($1, $2, $3, $4)`,
      [revisionId, document.id, sourceHash, drafts.length]
    )

    for (const [sequence, draft] of drafts.entries()) {
      const blockTypes = [...new Set(draft.blocks.map((block) => block.blockType.trim()).filter(Boolean))]
      const page = draft.blocks.find((block) => block.pageNumber !== undefined)?.pageNumber ?? null
      await client.query(
        `INSERT INTO ${schema}.knowledge_chunks
           (id, document_id, revision_id, index_version_id, knowledge_base_id,
            document_name, ext, page, primary_title, section_path, block_types,
            content, char_count, token_count, content_hash, source_kind, tags, sequence)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, '[]'::jsonb, $17)`,
        [
          randomUUID(),
          document.id,
          revisionId,
          indexVersionId,
          document.knowledgeBaseId,
          document.name,
          document.ext ?? parsed.fileType,
          page,
          searchFields.primaryTitle,
          draft.sectionPath.length > 0 ? draft.sectionPath.join(' > ') : searchFields.sectionPath,
          blockTypes.join(' '),
          draft.content,
          draft.content.length,
          Math.max(1, Math.ceil(draft.content.length / 4)),
          createKnowledgeChunkHash(draft.content, draft.blocks, fingerprint),
          searchFields.sourceKind,
          sequence
        ]
      )
    }

    await client.query(
      `UPDATE ${schema}.knowledge_documents
          SET active_revision_id = $2, status = 'indexed', updated_at = now()
        WHERE id = $1`,
      [document.id, revisionId]
    )
    // Console 的文档详情/原文按 index_version_items 里的 revision_id 取片段；
    // 不同步清单会让重建后的片段在 Console 里「消失」。
    await client.query(
      `INSERT INTO ${schema}.index_version_items (index_version_id, document_id, revision_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (index_version_id, document_id)
       DO UPDATE SET revision_id = EXCLUDED.revision_id`,
      [indexVersionId, document.id, revisionId]
    )
    await client.query(
      `DELETE FROM ${schema}.knowledge_chunks
        WHERE document_id = $1 AND revision_id <> $2`,
      [document.id, revisionId]
    )
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    return {
      ...base,
      status: 'failed',
      reason: error instanceof Error ? error.message : String(error)
    }
  } finally {
    client.release()
  }

  return {
    ...base,
    status: 'rebuilt',
    chunks: drafts.length,
    blockTypes: [...new Set(parsed.blocks.map((block) => block.blockType))],
    sourceKind: parsed.sourceKind
  }
}

export async function runKbChunkRebuild(options: RebuildOptions = {}): Promise<RebuildReport> {
  const connectionString = options.connectionString ?? process.env.KORE_PG_URL ?? DEFAULT_PG_URL
  const schema = options.schema ?? process.env.KORE_SCHEMA ?? KORE_SCHEMA
  const pool = createPgPool(connectionString)

  try {
    await pool.query(readFileSync(SCHEMA_SQL, 'utf8'))

    const params: unknown[] = []
    const filters = [`d.deleted_at IS NULL`]
    if (options.kbId) {
      params.push(options.kbId)
      filters.push(`d.knowledge_base_id = $${params.length}`)
    }
    const limitSql = options.limit && options.limit > 0 ? ` LIMIT ${Math.floor(options.limit)}` : ''
    const docsResult = await pool.query(
      `SELECT d.id, d.knowledge_base_id AS "knowledgeBaseId", d.name, d.ext,
              d.source_path AS "sourcePath", d.active_revision_id AS "activeRevisionId"
         FROM ${schema}.knowledge_documents d
        WHERE ${filters.join(' AND ')}
        ORDER BY d.name${limitSql}`,
      params
    )
    const documents = docsResult.rows as SourceDocument[]

    const beforeResult = await pool.query(`SELECT count(*)::int AS n FROM ${schema}.knowledge_chunks`)
    const chunksBefore = Number(beforeResult.rows[0].n)

    const embeddingPort = createEmbeddingPort()
    const items: DocumentReport[] = []

    const read = createEnvReader()
    const pdfContext = resolvePdfParseContext(read)
    const pdfParser = new KnowledgePdfParserService(
      options.nativePdfOnly ? { ...pdfContext, mineru: null } : pdfContext
    )
    const parseOptions: ParseKnowledgeDocumentOptions = {
      ocrImage: createOcrImageHandler(read),
      parsePdf: (buffer) => pdfParser.parse(buffer, parseOptions)
    }

    for (const document of documents) {
      const indexVersionResult = await pool.query(
        `SELECT index_version_id AS "indexVersionId"
           FROM ${schema}.knowledge_chunks
          WHERE document_id = $1
          LIMIT 1`,
        [document.id]
      )
      const indexVersionId = (indexVersionResult.rows[0] as { indexVersionId: string } | undefined)?.indexVersionId
      if (!indexVersionId) {
        items.push({
          id: document.id,
          name: document.name,
          ext: document.ext,
          status: 'skipped',
          chunks: 0,
          previousChunks: 0,
          blockTypes: [],
          sourceKind: null,
          reason: '文档没有绑定索引版本'
        })
        continue
      }

      items.push(
        await rebuildDocument(
          pool,
          schema,
          document,
          indexVersionId,
          embeddingPort.fingerprint,
          parseOptions
        )
      )
    }

    let embedded = 0
    let skipped = 0
    if (options.embed !== false && embeddingPort.available) {
      const builder = createIndexBuilder({ pool, schema, port: embeddingPort })
      const versions = await pool.query(
        `SELECT DISTINCT index_version_id AS "indexVersionId", knowledge_base_id AS "kbId"
           FROM ${schema}.knowledge_chunks`
      )
      for (const row of versions.rows as Array<{ indexVersionId: string; kbId: string }>) {
        const result = await builder.buildKnowledgeIndex({
          kbId: row.kbId,
          indexVersionId: row.indexVersionId
        })
        embedded += result.embedded
        skipped += result.skipped
      }
    }

    const afterResult = await pool.query(`SELECT count(*)::int AS n FROM ${schema}.knowledge_chunks`)
    const chunksAfter = Number(afterResult.rows[0].n)

    return {
      schema,
      documents: documents.length,
      rebuilt: items.filter((item) => item.status === 'rebuilt').length,
      failed: items.filter((item) => item.status === 'failed').length,
      skipped: items.filter((item) => item.status === 'skipped').length,
      chunksBefore,
      chunksAfter,
      embedding: {
        provider: embeddingPort.model,
        fingerprint: embeddingPort.fingerprint,
        dimensions: embeddingPort.dimensions,
        embedded,
        skipped
      },
      items
    }
  } finally {
    await pool.end()
  }
}

function readArg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`)
  return index >= 0 ? process.argv[index + 1] : undefined
}

const invokedDirectly =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]

if (invokedDirectly) {
  const limit = readArg('limit')
  runKbChunkRebuild({
    kbId: readArg('kb'),
    limit: limit === undefined ? undefined : Number(limit),
    nativePdfOnly: process.argv.includes('--native-pdf')
  })
    .then((report) => {
      console.log(`[rebuild-kb] schema=${report.schema} 文档=${report.documents}`)
      console.log(`  重建=${report.rebuilt} 失败=${report.failed} 跳过=${report.skipped}`)
      console.log(`  片段 ${report.chunksBefore} → ${report.chunksAfter}`)
      console.log(
        `  向量 provider=${report.embedding.provider} dim=${report.embedding.dimensions} ` +
          `embedded=${report.embedding.embedded} skipped=${report.embedding.skipped}`
      )
      for (const item of report.items.filter((entry) => entry.status !== 'rebuilt')) {
        console.log(`  [${item.status}] ${item.name}: ${item.reason ?? ''}`)
      }
      if (report.failed > 0) process.exitCode = 1
    })
    .catch((error) => {
      console.error('[rebuild-kb] 重建失败:', error instanceof Error ? error.message : String(error))
      process.exitCode = 1
    })
}
