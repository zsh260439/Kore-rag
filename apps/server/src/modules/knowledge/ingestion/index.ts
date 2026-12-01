/**
 * 负责：知识入库（解析 + 结构切分）的公开出口，供集成侧装配调用。
 * 不负责：持久化、上传入口与索引构建（由集成侧接线）。
 */

export { parseKnowledgeDocument } from './knowledge-document.parser.js'
export { buildChunksFromBlocks } from './knowledge-chunk-builder.js'
export { parseMarkdownDocument, parsePdfDocument } from './knowledge-document.parser.js'
export { parseDocxDocument } from './knowledge-document.docx.js'
export { parseTextDocument } from './knowledge-document.text.js'
export { parseMineruContentList, parseMineruContentListV2 } from './mineru-content-list.parser.js'
export { normalizeChunkConfig, parseChunkConfig } from './knowledge-document.chunk-config.js'
export { buildKnowledgeChunkSearchableFields } from './knowledge-searchable-fields.js'
export {
  createDefaultParseOptions,
  createParseOptions,
  indexDocumentFromSource
} from './knowledge-document-indexer.js'
export type { DocumentIndexResult, IndexableDocument } from './knowledge-document-indexer.js'
export {
  createKnowledgeChunkHash,
  hashFile,
  isKnowledgeSyncDue,
  isMissingSourceFileError
} from './knowledge-document.rules.js'
export {
  decidePdfParser,
  enhanceRiskyMineruPagesWithVlm,
  inspectPdf,
  mergeMissingNativePages,
  shouldEnhancePdfPageWithVlm
} from './knowledge-pdf-routing.js'
export type {
  DocumentOcrImageHandler,
  DocumentOcrImageInput,
  DocumentOcrResult,
  DocumentOcrSummary,
  ParsedDocument,
  ParseKnowledgeDocumentOptions,
  StructuredBlock
} from './knowledge-document.types.js'
export type { ChunkDraft } from './knowledge-chunk-builder.js'
export type { KnowledgeChunkSearchableFields, KnowledgeDocumentSearchSource } from './knowledge-searchable-fields.js'
