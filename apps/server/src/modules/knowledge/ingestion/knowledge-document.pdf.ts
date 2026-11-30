/**
 * 负责：pdf 文本层解析——逐页取文本、切页内块、合并 OCR 页、判定 sourceKind。
 * 不负责：缺文本页的 OCR 动作（见 knowledge-document.pdf-ocr）、mineru 分支（在 service 里）。
 * 被谁调用：knowledge-document.parser 的 handler 表；KnowledgePdfParserService 复用。
 */

import { PDFParse } from 'pdf-parse'

import { createBlockSink, joinRawContent, pushStructuredBlock } from './knowledge-document.block-sink.js'
import { splitParagraphs } from './knowledge-document.plain-text.js'
import { parsePdfPagesWithOcr } from './knowledge-document.pdf-ocr.js'
import type { DocumentOcrSummary, ParseKnowledgeDocumentOptions, ParsedDocument, StructuredBlock } from './knowledge-document.types.js'

// ===== 1. 页与块 =====

type PdfPage = {
  pageNumber: number
  content: string
}

function hasPdfPageText(content: string): boolean {
  return content.replace(/\s+/g, '').length > 0
}

/** 一页 → 若干块：能切段就逐段，切不出就整页一块。 */
function splitPdfPageToBlocks(pageContent: string, pageNumber: number): StructuredBlock[] {
  const paragraphs = splitParagraphs(pageContent)

  if (paragraphs.length === 0) {
    return [
      {
        blockType: 'page',
        content: pageContent.trim(),
        pageNumber,
        sectionPath: [`第 ${pageNumber} 页`]
      }
    ]
  }

  return paragraphs.map((paragraph) => ({
    blockType: 'page_paragraph',
    content: paragraph,
    pageNumber,
    sectionPath: [`第 ${pageNumber} 页`]
  }))
}

/** 按页归并：文本层块在前，OCR 块追加到同页之后。 */
function collectPdfPageBlocks(textPages: PdfPage[], ocrBlocks: StructuredBlock[]): Map<number, StructuredBlock[]> {
  const pageBlocks = new Map<number, StructuredBlock[]>()

  for (const page of textPages) {
    pageBlocks.set(page.pageNumber, splitPdfPageToBlocks(page.content, page.pageNumber))
  }

  for (const block of ocrBlocks) {
    if (typeof block.pageNumber === 'number') {
      pageBlocks.set(block.pageNumber, [...(pageBlocks.get(block.pageNumber) ?? []), block])
    }
  }

  return pageBlocks
}

// ===== 2. sourceKind 判定 =====

/** 平均页长过短或行数过多，视为版式复杂。 */
function detectPdfSourceKind(pageContents: string[]): ParsedDocument['sourceKind'] {
  const averageLineCount =
    pageContents.reduce((total, page) => total + page.split('\n').filter(Boolean).length, 0) /
    Math.max(pageContents.length, 1)
  const averageLength =
    pageContents.reduce((total, page) => total + page.length, 0) / Math.max(pageContents.length, 1)

  if (averageLength < 120 || averageLineCount > 40) {
    return 'pdf-complex'
  }

  return 'pdf-copyable'
}

function resolvePdfSourceKind(
  summary: DocumentOcrSummary,
  textPages: PdfPage[]
): ParsedDocument['sourceKind'] {
  if (summary.recognizedPages > 0) {
    return 'pdf-ocr'
  }

  if (textPages.length > 0) {
    return detectPdfSourceKind(textPages.map((page) => page.content))
  }

  return 'pdf-visual'
}

// ===== 3. 入口 =====

export async function parsePdfDocument(
  buffer: Buffer,
  options: ParseKnowledgeDocumentOptions
): Promise<ParsedDocument> {
  const parser = new PDFParse({ data: buffer })
  try {
    const textResult = await parser.getText()
    const pages: PdfPage[] = textResult.pages.map((page) => ({
      pageNumber: page.num,
      content: String(page.text || '').trim()
    }))
    const textPages = pages.filter((page) => hasPdfPageText(page.content))
    const emptyPageNumbers = pages
      .filter((page) => !hasPdfPageText(page.content))
      .map((page) => page.pageNumber)
    // 只 OCR 没有可复制文本的页面，避免重复识别并保留原始页序。
    const ocrResult = await parsePdfPagesWithOcr(parser, options, emptyPageNumbers)
    const pageBlocks = collectPdfPageBlocks(textPages, ocrResult.blocks)
    const sink = createBlockSink()

    for (const page of pages) {
      for (const block of pageBlocks.get(page.pageNumber) ?? []) {
        pushStructuredBlock(sink, block)
      }
    }

    return {
      fileType: 'pdf',
      sourceKind: resolvePdfSourceKind(ocrResult.summary, textPages),
      rawContent: joinRawContent(sink),
      blocks: sink.blocks,
      ocr: emptyPageNumbers.length > 0 ? ocrResult.summary : undefined
    }
  } finally {
    await parser.destroy()
  }
}
