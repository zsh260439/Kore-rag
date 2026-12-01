/**
 * 负责：把一篇已落盘的文档解析 → 切块 → 事务写入 revision + chunks + 同步索引清单。
 * 不负责：文件下载 / 上传落盘 / HTTP 契约；调用方必须提供真实 source_path 与索引版本。
 * 被谁调用：scripts/rebuild-kb-chunks.ts（全量重建）与 knowledge.service（上传即索引）。
 */
import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import { buildChunksFromBlocks } from './knowledge-chunk-builder.js'
import { parseKnowledgeDocument } from './knowledge-document.parser.js'
import { createKnowledgeChunkHash, hashFile } from './knowledge-document.rules.js'
import {
  createEnvReader,
  createOcrImageHandler,
  resolvePdfParseContext,
  type EnvReader
} from './knowledge-ingestion-config.js'
import { KnowledgePdfParserService } from './knowledge-pdf-parser.service.js'
import { buildKnowledgeChunkSearchableFields } from './knowledge-searchable-fields.js'
import type { ParseKnowledgeDocumentOptions } from './knowledge-document.types.js'
import type { StructureAwareChunkConfig } from '@kore/share-type'

export interface IndexableDocument {
  id: string
  knowledgeBaseId: string
  name: string
  ext: string | null
  sourcePath: string | null
}

export interface DocumentIndexResult {
  status: 'indexed' | 'failed'
  chunks: number
  blockTypes: string[]
  sourceKind: string | null
  reason?: string
}

/**
 * 单篇：解析 → 切块 → 事务写 revision + chunks → 切指针 → 同步清单 → 删旧片段。
 * 任何一步失败都返回 failed 与真实原因，不写半成品。
 */
export async function indexDocumentFromSource(
  pool: Pool,
  schema: string,
  document: IndexableDocument,
  indexVersionId: string,
  fingerprint: string,
  parseOptions: ParseKnowledgeDocumentOptions,
  chunkConfig: StructureAwareChunkConfig
): Promise<DocumentIndexResult> {
  const base: DocumentIndexResult = { status: 'failed', chunks: 0, blockTypes: [], sourceKind: null }

  if (!document.sourcePath) {
    return { ...base, reason: 'source_path 为空，无法解析' }
  }

  let parsed
  try {
    parsed = await parseKnowledgeDocument(document.sourcePath, parseOptions)
  } catch (error) {
    return { ...base, reason: error instanceof Error ? error.message : String(error) }
  }

  const drafts = buildChunksFromBlocks(parsed.blocks, chunkConfig)
  if (drafts.length === 0) {
    const detail = parsed.ocr?.message ?? parsed.ocr?.status ?? 'no-ocr'
    return {
      ...base,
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
    await client.query(
      `INSERT INTO ${schema}.index_version_items (index_version_id, document_id, revision_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (index_version_id, document_id)
       DO UPDATE SET revision_id = EXCLUDED.revision_id`,
      [indexVersionId, document.id, revisionId]
    )
    await client.query(
      // 只清同一索引版本里的旧 revision；历史版本的片段必须留给回滚。
      `DELETE FROM ${schema}.knowledge_chunks
        WHERE document_id = $1 AND index_version_id = $2 AND revision_id <> $3`,
      [document.id, indexVersionId, revisionId]
    )
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    return { ...base, reason: error instanceof Error ? error.message : String(error) }
  } finally {
    client.release()
  }

  return {
    status: 'indexed',
    chunks: drafts.length,
    blockTypes: [...new Set(parsed.blocks.map((block) => block.blockType))],
    sourceKind: parsed.sourceKind
  }
}

let cachedParseOptions: ParseKnowledgeDocumentOptions | null = null

/** 按给定环境读取器构造解析选项；设置覆盖 OCR 时由调用方传入合并后的读取器。 */
export function createParseOptions(read: EnvReader): ParseKnowledgeDocumentOptions {
  const pdfParser = new KnowledgePdfParserService(resolvePdfParseContext(read))
  const options: ParseKnowledgeDocumentOptions = {
    ocrImage: createOcrImageHandler(read),
    parsePdf: (buffer) => pdfParser.parse(buffer, options)
  }
  return options
}

/**
 * 服务进程内的解析选项：OCR 与 PDF 路由都读环境配置，构造一次后复用。
 * 与 scripts/rebuild-kb-chunks.ts 的口径一致（允许 MinerU），避免两条链路切出不同结果。
 */
export function createDefaultParseOptions(): ParseKnowledgeDocumentOptions {
  if (cachedParseOptions !== null) return cachedParseOptions
  cachedParseOptions = createParseOptions(createEnvReader())
  return cachedParseOptions
}
