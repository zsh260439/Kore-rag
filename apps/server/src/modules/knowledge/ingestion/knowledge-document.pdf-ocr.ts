/**
 * 负责：pdf 里「没有可复制文本」那几页的 OCR——截页、逐页调回调、把 OCR 文本切成块并汇总。
 * 不负责：pdf 文本层解析与 sourceKind 判定（见 knowledge-document.pdf）。
 * 被谁调用：knowledge-document.pdf 的 parsePdfDocument。
 */

import type { PDFParse } from 'pdf-parse'

import { resolvePlainTextTitle, splitParagraphs } from './knowledge-document.plain-text.js'
import type {
  DocumentOcrResult,
  DocumentOcrSummary,
  ParseKnowledgeDocumentOptions,
  StructuredBlock
} from './knowledge-document.types.js'

// ===== 1. 结果汇总 =====

function summarizePdfOcr(blocks: StructuredBlock[], results: DocumentOcrResult[]): DocumentOcrSummary {
  const failedResult = results.find((result) => result.status !== 'success')
  return {
    status: blocks.length > 0 ? 'success' : failedResult?.status ?? 'empty',
    attemptedPages: results.length,
    recognizedPages: blocks.length,
    message: failedResult?.message
  }
}

function emptyPdfOcrResult(status: DocumentOcrSummary['status']): {
  blocks: StructuredBlock[]
  summary: DocumentOcrSummary
} {
  return {
    blocks: [],
    summary: { status, attemptedPages: 0, recognizedPages: 0 }
  }
}

// ===== 2. OCR 块切分 =====

/** 单页 OCR 文本：不足两段就整页一块；否则识别出的标题升级为 heading。 */
function splitOcrPageToBlocks(
  content: string,
  pageNumber: number,
  metadata: Record<string, unknown>
): StructuredBlock[] {
  const pagePath = `第 ${pageNumber} 页`
  const paragraphs = splitParagraphs(content)
  if (paragraphs.length < 2) {
    return [{ blockType: 'ocr_page', content: content.trim(), pageNumber, sectionPath: [pagePath], metadata }]
  }

  let heading = ''
  return paragraphs.map((paragraph) => {
    const title = resolvePlainTextTitle(paragraph)
    if (title) {
      heading = title
    }

    return {
      blockType: title ? 'heading' : 'ocr_paragraph',
      content: paragraph,
      title: title ?? undefined,
      level: title ? 2 : undefined,
      pageNumber,
      sectionPath: heading ? [pagePath, heading] : [pagePath],
      metadata
    }
  })
}

// ===== 3. 逐页识别 =====

export async function parsePdfPagesWithOcr(
  parser: PDFParse,
  options: ParseKnowledgeDocumentOptions,
  pageNumbers: number[]
): Promise<{ blocks: StructuredBlock[]; summary: DocumentOcrSummary }> {
  const ocrImage = options.ocrImage
  if (pageNumbers.length === 0) {
    return emptyPdfOcrResult('empty')
  }

  if (!ocrImage) {
    return emptyPdfOcrResult('not_configured')
  }

  const screenshotResult = await parser.getScreenshot({
    partial: pageNumbers,
    desiredWidth: 1600,
    imageBuffer: true,
    imageDataUrl: false
  })
  const blocks: StructuredBlock[] = []
  const results: DocumentOcrResult[] = []

  for (const page of screenshotResult.pages) {
    const result = await ocrImage({
      buffer: Buffer.from(page.data),
      mimeType: 'image/png',
      sourceName: `pdf page ${page.pageNumber}`
    })
    results.push(result)

    if (result.status !== 'success' || !result.text) {
      if (result.status === 'not_configured' || result.status === 'limit_reached') {
        break
      }
      continue
    }

    blocks.push(...splitOcrPageToBlocks(result.text, page.pageNumber, {
      ocr: true,
      imageSource: 'pdf_page_screenshot',
      width: page.width,
      height: page.height,
      scale: page.scale
    }))
  }

  return { blocks, summary: summarizePdfOcr(blocks, results) }
}
