/**
 * 负责：纯文本（txt 及未知扩展名的兜底）解析——按空行切段，命中标题启发式的段落升为 heading。
 * 不负责：markdown 语法、pdf / docx 等带结构的格式。
 * 被谁调用：knowledge-document.parser 的 handler 表。
 */

import { createBlockSink, joinRawContent, pushStructuredBlock } from './knowledge-document.block-sink.js'
import { resolvePlainTextTitle, splitParagraphs } from './knowledge-document.plain-text.js'
import type { ParsedDocument } from './knowledge-document.types.js'

// ===== 1. 解析 =====

export async function parseTextDocument(content: string): Promise<ParsedDocument> {
  const sink = createBlockSink()
  let currentSectionPath: string[] = []

  for (const paragraph of splitParagraphs(content)) {
    const title = resolvePlainTextTitle(paragraph)

    if (!title) {
      pushStructuredBlock(sink, {
        blockType: 'paragraph',
        content: paragraph,
        sectionPath: currentSectionPath
      })
      continue
    }

    currentSectionPath = [title]
    pushStructuredBlock(sink, {
      blockType: 'heading',
      content: title,
      title,
      level: 1,
      sectionPath: currentSectionPath
    })

    const body = paragraph.slice(title.length).replace(/^[:：\-\s]+/, '').trim()
    if (body) {
      pushStructuredBlock(sink, {
        blockType: 'paragraph',
        content: body,
        sectionPath: currentSectionPath
      })
    }
  }

  return {
    fileType: 'txt',
    sourceKind: 'text',
    rawContent: joinRawContent(sink),
    blocks: sink.blocks
  }
}
