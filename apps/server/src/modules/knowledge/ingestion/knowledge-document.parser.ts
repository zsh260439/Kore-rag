/**
 * 负责：知识文档解析入口——读文件、按扩展名查表分派到对应格式 handler，并保持既有导出路径不变。
 * 不负责：任何格式的具体解析、清洗、切块（见同目录 knowledge-document.*.ts 各 handler）。
 * 被谁调用：KnowledgeDocumentService、KnowledgePdfParserService。
 */

import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'

import { parseDocxDocument } from './knowledge-document.docx.js'
import { parseMarkdownDocument } from './knowledge-document.markdown.js'
import { parsePdfDocument } from './knowledge-document.pdf.js'
import { parseTextDocument } from './knowledge-document.text.js'
import type { ParseKnowledgeDocumentOptions, ParsedDocument } from './knowledge-document.types.js'

// ===== 1. 类型（原路径继续可用） =====

export type {
  DocumentOcrImageHandler,
  DocumentOcrImageInput,
  DocumentOcrResult,
  DocumentOcrSummary,
  ParsedDocument,
  ParseKnowledgeDocumentOptions,
  StructuredBlock
} from './knowledge-document.types.js'

// ===== 2. 解析函数（原路径继续可用） =====

export { parseMarkdownDocument, parsePdfDocument }

// ===== 3. 格式 → 解析函数 =====

type DocumentHandler = (buffer: Buffer, options: ParseKnowledgeDocumentOptions) => Promise<ParsedDocument>

/** 纯文本 handler：没有扩展名或扩展名不认识时也用它兜底。 */
const parseTextHandler: DocumentHandler = (buffer) => parseTextDocument(buffer.toString('utf-8'))

/**
 * 一张显式的格式表：新增一种格式 = 加一行映射 + 同目录加一个 handler 文件，
 * 不需要再往 if/else 里塞分支，也不需要改 parseKnowledgeDocument。
 */
const DOCUMENT_HANDLERS = new Map<string, DocumentHandler>([
  ['md', (buffer) => parseMarkdownDocument(buffer.toString('utf-8'))],
  ['txt', parseTextHandler],
  ['docx', parseDocxDocument],
  ['pdf', (buffer, options) => options.parsePdf?.(buffer) ?? parsePdfDocument(buffer, options)]
])

// ===== 4. 入口 =====

export async function parseKnowledgeDocument(
  storagePath: string,
  options: ParseKnowledgeDocumentOptions = {}
): Promise<ParsedDocument> {
  const fileType = extname(storagePath).toLowerCase().slice(1) || 'txt'
  const buffer = await readFile(storagePath)
  const handler = DOCUMENT_HANDLERS.get(fileType) ?? parseTextHandler
  return handler(buffer, options)
}
