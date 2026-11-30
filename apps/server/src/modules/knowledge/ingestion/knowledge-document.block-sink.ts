/**
 * 负责：按顺序累积结构化块，维护 rawContent 的拼接与块内字符偏移。
 * 不负责：块是"什么"（各格式 handler 自己决定 blockType、sectionPath、metadata）。
 * 被谁调用：knowledge-document.markdown / text / pdf / pdf-ocr / docx-blocks / docx-images。
 */

import type { StructuredBlock } from './knowledge-document.types.js'

// ===== 1. 累加器 =====

export type BlockSink = {
  blocks: StructuredBlock[]
  rawParts: string[]
  rawOffset: number
}

export function createBlockSink(): BlockSink {
  return { blocks: [], rawParts: [], rawOffset: 0 }
}

// ===== 2. 写入 =====

/**
 * 写入一块正文：空内容直接丢弃，偏移按「块之间空一行」推进，
 * 保证 startOffset / endOffset 与最终 rawContent 能对上。
 */
export function pushStructuredBlock(sink: BlockSink, block: StructuredBlock): void {
  // PostgreSQL text 不接受 U+0000：pdf-parse 会把 `cd/m²` 这类上下标拆出 NUL 字节，
  // 直接入库会整篇失败。在唯一写入点剔除，保证所有格式共用同一条清洗规则。
  const normalizedContent = block.content.replace(/\u0000/g, '').trim()
  if (!normalizedContent) {
    return
  }

  const separatorLength = sink.rawParts.length > 0 ? 2 : 0
  const startOffset = sink.rawOffset + separatorLength
  const endOffset = startOffset + normalizedContent.length
  sink.rawParts.push(normalizedContent)
  sink.blocks.push({
    ...block,
    content: normalizedContent,
    startOffset,
    endOffset
  })
  sink.rawOffset = endOffset
}

// ===== 3. 汇总 =====

/** 原始正文：所有块按写入顺序、空行拼接。 */
export function joinRawContent(sink: BlockSink): string {
  return sink.rawParts.join('\n\n').trim()
}
