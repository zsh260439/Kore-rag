/**
 * 负责：docx 入口编排——解包、按正文顺序走 p / tbl、段落与表格之后补图片 OCR。
 * 不负责：段落/表格/图片各自的细节（见 docx-blocks、docx-images）。
 * 被谁调用：knowledge-document.parser 的 handler 表。
 */

import JSZip from 'jszip'

import { joinRawContent } from './knowledge-document.block-sink.js'
import { parseDocxParagraph, parseDocxTable } from './knowledge-document.docx-blocks.js'
import { createDocxParseContext, type DocxParseContext } from './knowledge-document.docx-context.js'
import {
  appendDocxImageOcrBlocks,
  appendUnreferencedDocxImageOcrBlocks,
  parseDocxImageRelationships,
  type DocxImageOcrSession
} from './knowledge-document.docx-images.js'
import { findFirstChildElement, getChildElements, loadDocxXml, matchesElementName } from './knowledge-document.docx-xml.js'
import type { DocumentOcrImageHandler, ParseKnowledgeDocumentOptions, ParsedDocument } from './knowledge-document.types.js'

// ===== 1. 建上下文 =====

async function createDocxContext(
  zip: JSZip,
  ocrImage?: DocumentOcrImageHandler
): Promise<{ context: DocxParseContext; imageSession: DocxImageOcrSession }> {
  const context = createDocxParseContext({
    stylesXml: await loadDocxXml(zip, 'word/styles.xml'),
    numberingXml: await loadDocxXml(zip, 'word/numbering.xml')
  })
  const imageRelationships = parseDocxImageRelationships(await loadDocxXml(zip, 'word/_rels/document.xml.rels'))
  return { context, imageSession: { zip, imageRelationships, context, ocrImage } }
}

// ===== 2. 正文遍历 =====

async function walkDocxBody(body: Element, session: DocxImageOcrSession): Promise<void> {
  for (const child of getChildElements(body)) {
    if (matchesElementName(child, 'p')) {
      parseDocxParagraph(child, session.context)
      await appendDocxImageOcrBlocks(child, session)
      continue
    }

    if (matchesElementName(child, 'tbl')) {
      parseDocxTable(child, session.context)
      await appendDocxImageOcrBlocks(child, session)
    }
  }
}

// ===== 3. 入口 =====

export async function parseDocxDocument(
  buffer: Buffer,
  options: ParseKnowledgeDocumentOptions
): Promise<ParsedDocument> {
  // 直接读取 OOXML，正文结构与嵌入图片才能进入同一条入库链路。
  const zip = await JSZip.loadAsync(buffer)
  const documentXml = await loadDocxXml(zip, 'word/document.xml')

  if (!documentXml?.documentElement) {
    throw new Error('DOCX 缺少 word/document.xml')
  }

  const { context, imageSession } = await createDocxContext(zip, options.ocrImage)

  const body = findFirstChildElement(documentXml.documentElement, 'body')
  if (!body) {
    return {
      fileType: 'docx',
      sourceKind: 'text',
      rawContent: '',
      blocks: []
    }
  }

  await walkDocxBody(body, imageSession)
  await appendUnreferencedDocxImageOcrBlocks(imageSession)

  return {
    fileType: 'docx',
    sourceKind: 'text',
    rawContent: joinRawContent(context),
    blocks: context.blocks
  }
}
