/**
 * 负责：docx 解析的上下文对象——块累加器 + 标题栈 + 样式表 + 编号表 + 已处理图片。
 * 不负责：任何解析动作，只是把跨块共享的状态收在一处。
 * 被谁调用：knowledge-document.docx（构造）、docx-blocks / docx-images（读写）。
 */

import { createBlockSink, type BlockSink } from './knowledge-document.block-sink.js'
import { parseDocxNumbering, type DocxNumberingDefinition } from './knowledge-document.docx-numbering.js'
import type { DocxListState } from './knowledge-document.docx-list-marker.js'
import { parseDocxStyles, type DocxStyleDefinition } from './knowledge-document.docx-styles.js'

// ===== 1. 上下文 =====

export type DocxParseContext = BlockSink & {
  /** 当前标题路径，随段落的标题级别推进/回退。 */
  headingStack: string[]
  styles: Map<string, DocxStyleDefinition>
  numbering: DocxNumberingDefinition
  numberingState: DocxListState
  processedImagePaths: Set<string>
}

// ===== 2. 构造 =====

export function createDocxParseContext(input: {
  stylesXml: Document | null
  numberingXml: Document | null
}): DocxParseContext {
  return {
    ...createBlockSink(),
    headingStack: [],
    styles: parseDocxStyles(input.stylesXml),
    numbering: parseDocxNumbering(input.numberingXml),
    numberingState: new Map(),
    processedImagePaths: new Set()
  }
}
