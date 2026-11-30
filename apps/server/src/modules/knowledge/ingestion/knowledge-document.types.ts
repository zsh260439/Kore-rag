/**
 * 负责：知识文档解析的公共类型——结构化块、解析结果、OCR 回调契约、入口选项。
 * 不负责：任何解析逻辑与数据加工。
 * 被谁调用：knowledge-document.parser 及其各格式 handler、OCR/PDF 服务只经 parser 转出。
 */

// ===== 1. 结构化块 =====

export interface StructuredBlock {
  blockType: string
  content: string
  title?: string
  pageNumber?: number
  level?: number
  sectionPath: string[]
  startOffset?: number
  endOffset?: number
  metadata?: Record<string, unknown>
}

// ===== 2. 解析结果 =====

export interface ParsedDocument {
  fileType: string
  sourceKind: 'text' | 'pdf-copyable' | 'pdf-complex' | 'pdf-visual' | 'pdf-ocr' | 'pdf-mineru'
  blocks: StructuredBlock[]
  rawContent: string
  ocr?: DocumentOcrSummary
  parser?: {
    engine: 'native' | 'mineru'
    reasons: string[]
  }
}

// ===== 3. OCR 回调契约 =====

export type DocumentOcrImageInput = {
  buffer: Buffer
  mimeType: string
  sourceName: string
}

export type DocumentOcrResult = {
  status: 'success' | 'not_configured' | 'failed' | 'empty' | 'limit_reached'
  text?: string
  message?: string
}

export type DocumentOcrSummary = {
  status: DocumentOcrResult['status']
  attemptedPages: number
  recognizedPages: number
  message?: string
}

/** 图片识别回调：由上层注入，解析层不关心用哪个模型。 */
export type DocumentOcrImageHandler = (image: DocumentOcrImageInput) => Promise<DocumentOcrResult>

// ===== 4. 入口选项 =====

export type ParseKnowledgeDocumentOptions = {
  ocrImage?: DocumentOcrImageHandler
  parsePdf?: (buffer: Buffer) => Promise<ParsedDocument>
}
