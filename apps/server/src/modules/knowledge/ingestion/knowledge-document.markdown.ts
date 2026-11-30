/**
 * 负责：markdown 一族的解析——mdast 树 → 结构化块（标题栈、代码块、段落）。
 * 不负责：文件读取与格式判定（入口在 knowledge-document.parser），也不做切块。
 * 被谁调用：knowledge-document.parser 的 handler 表；KnowledgePdfParserService 复用。
 */

import { unified } from 'unified'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'

import { compactWhitespace } from './common/normalize.js'
import { createBlockSink, joinRawContent, pushStructuredBlock } from './knowledge-document.block-sink.js'
import type { ParsedDocument } from './knowledge-document.types.js'

// ===== 1. 类型 =====

type MarkdownNode = Record<string, unknown>

type MarkdownTree = {
  children?: MarkdownNode[]
}

// ===== 2. 文本抽取 =====

/** 递归取节点下的纯文本：有 value 直接用，否则拼子节点。 */
function collectMarkdownText(node: unknown): string {
  if (!node || typeof node !== 'object') {
    return ''
  }

  const value = node as { value?: string; children?: unknown[] }

  if (typeof value.value === 'string') {
    return value.value
  }

  if (!Array.isArray(value.children)) {
    return ''
  }

  return compactWhitespace(value.children.map((child) => collectMarkdownText(child)).join(' '))
}

// ===== 3. 解析 =====

export async function parseMarkdownDocument(content: string): Promise<ParsedDocument> {
  const tree = unified().use(remarkParse).use(remarkGfm).parse(content) as unknown as MarkdownTree
  const sink = createBlockSink()
  const headingStack: string[] = []

  for (const node of tree.children ?? []) {
    if (node.type === 'heading') {
      const text = collectMarkdownText(node).trim()
      if (!text) {
        continue
      }

      const depth = Number(node.depth || 1)
      headingStack.splice(Math.max(depth - 1, 0))
      headingStack[depth - 1] = text
      pushStructuredBlock(sink, {
        blockType: 'heading',
        content: text,
        title: text,
        level: depth,
        sectionPath: headingStack.filter(Boolean)
      })
      continue
    }

    if (node.type === 'code') {
      const text = String(node.value || '').trim()
      if (!text) {
        continue
      }

      pushStructuredBlock(sink, {
        blockType: 'code',
        content: text,
        sectionPath: headingStack.filter(Boolean)
      })
      continue
    }

    const text = collectMarkdownText(node).trim()
    if (!text) {
      continue
    }

    pushStructuredBlock(sink, {
      blockType: String(node.type || 'paragraph'),
      content: text,
      sectionPath: headingStack.filter(Boolean)
    })
  }

  return {
    fileType: 'md',
    sourceKind: 'text',
    rawContent: joinRawContent(sink),
    blocks: sink.blocks
  }
}
