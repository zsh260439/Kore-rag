/**
 * 负责：docx 内嵌图片——解析图片关系、找出段落/表格引用的图片、逐张调 OCR 追加块。
 * 不负责：OCR 本身（回调由上层注入），也不负责文字段落与表格。
 * 被谁调用：knowledge-document.docx（每段/每表之后、以及收尾补漏）。
 */

import { extname, posix as pathPosix } from 'node:path'
import type JSZip from 'jszip'

import { dedupeByKey } from './common/dedupe.js'
import { pushStructuredBlock } from './knowledge-document.block-sink.js'
import type { DocxParseContext } from './knowledge-document.docx-context.js'
import { findElementsByName, getAttributeValue } from './knowledge-document.docx-xml.js'
import type { DocumentOcrImageHandler } from './knowledge-document.types.js'

// ===== 1. 图片关系表 =====

export function parseDocxImageRelationships(relationshipsXml: Document | null): Map<string, string> {
  const relationships = new Map<string, string>()
  if (!relationshipsXml?.documentElement) {
    return relationships
  }

  for (const relationship of findElementsByName(relationshipsXml.documentElement, 'Relationship')) {
    const id = getAttributeValue(relationship, 'Id')
    const target = getAttributeValue(relationship, 'Target')
    const type = getAttributeValue(relationship, 'Type') || ''
    if (!id || !target || !type.toLowerCase().includes('/image')) {
      continue
    }

    relationships.set(id, normalizeDocxRelationshipTarget(target))
  }

  return relationships
}

/** 关系里的 Target 可能是包内绝对路径，也可能相对 word/。 */
function normalizeDocxRelationshipTarget(target: string): string {
  if (target.startsWith('/')) {
    return target.replace(/^\/+/, '')
  }

  return pathPosix.normalize(pathPosix.join('word', target))
}

/** 一段/一表里引用到的图片关系 id（DrawingML 的 blip + VML 的 imagedata）。 */
export function extractDocxImageRelationshipIds(node: Node): string[] {
  const ids: string[] = []

  for (const blip of findElementsByName(node, 'blip')) {
    const embedId = getAttributeValue(blip, 'embed')
    const linkId = getAttributeValue(blip, 'link')
    if (embedId) {
      ids.push(embedId)
    }
    if (linkId) {
      ids.push(linkId)
    }
  }

  for (const imageData of findElementsByName(node, 'imagedata')) {
    const id = getAttributeValue(imageData, 'id')
    if (id) {
      ids.push(id)
    }
  }

  return dedupeByKey(ids, (id) => id)
}

// ===== 2. MIME =====

function resolveImageMimeType(imagePath: string): string {
  const extension = extname(imagePath).toLowerCase()
  if (extension === '.jpg' || extension === '.jpeg') {
    return 'image/jpeg'
  }

  if (extension === '.gif') {
    return 'image/gif'
  }

  if (extension === '.webp') {
    return 'image/webp'
  }

  return 'image/png'
}

// ===== 3. OCR 会话 =====

/** 一次 docx 解析内共享的图片 OCR 现场：包、关系表、上下文与回调。 */
export type DocxImageOcrSession = {
  zip: JSZip
  imageRelationships: Map<string, string>
  context: DocxParseContext
  ocrImage?: DocumentOcrImageHandler
}

/** 按节点收集到的关系 id 逐张识别；同一张图只识别一次。 */
export async function appendDocxImageOcrBlocks(node: Node, session: DocxImageOcrSession): Promise<void> {
  if (!session.ocrImage) {
    return
  }

  for (const relationshipId of extractDocxImageRelationshipIds(node)) {
    const imagePath = session.imageRelationships.get(relationshipId)
    if (!imagePath || session.context.processedImagePaths.has(imagePath)) {
      continue
    }

    await appendDocxImageOcrBlock(imagePath, session)
  }
}

/** 收尾补漏：正文没引用到（如页眉页脚、浮动图）的 word/media/* 也识别一遍。 */
export async function appendUnreferencedDocxImageOcrBlocks(session: DocxImageOcrSession): Promise<void> {
  if (!session.ocrImage) {
    return
  }

  for (const imagePath of Object.keys(session.zip.files).filter((item) => item.startsWith('word/media/'))) {
    if (!session.context.processedImagePaths.has(imagePath)) {
      await appendDocxImageOcrBlock(imagePath, session)
    }
  }
}

async function appendDocxImageOcrBlock(imagePath: string, session: DocxImageOcrSession): Promise<void> {
  const { context, ocrImage } = session
  const entry = session.zip.file(imagePath)
  if (!entry || !ocrImage) {
    return
  }

  context.processedImagePaths.add(imagePath)
  const imageBuffer = await entry.async('nodebuffer')
  const result = await ocrImage({
    buffer: imageBuffer,
    mimeType: resolveImageMimeType(imagePath),
    sourceName: imagePath
  })

  if (result.status !== 'success' || !result.text) {
    return
  }

  pushStructuredBlock(context, {
    blockType: 'ocr_image',
    content: result.text,
    sectionPath: context.headingStack.filter(Boolean),
    metadata: {
      ocr: true,
      imageSource: 'docx_embedded_image',
      imagePath
    }
  })
}
