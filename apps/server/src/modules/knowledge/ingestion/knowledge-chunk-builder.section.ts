/**
 * 负责：chunk 生成前的结构切分——按章节边界切开、合并孤立标题、拆开超长解析块。
 * 不负责：块内文本渲染、overlap 回带、草稿对象构造（见 .draft），也不负责长度兜底打包（主文件）。
 * 被谁调用：knowledge-chunk-builder 的 buildChunksFromBlocks。
 */

import type { StructuredBlock } from './knowledge-document.parser.js'

export type ChunkSection = {
  blocks: StructuredBlock[]
}

/** 先按同一 section 切开，避免同级章节被粗暴拼成一个召回单元。 */
export function splitBlocksBySection(blocks: StructuredBlock[]): ChunkSection[] {
  if (blocks.length === 0) {
    return []
  }

  const sectionHeadingLevel = resolveSectionHeadingLevel(blocks)
  if (!sectionHeadingLevel) {
    return [{ blocks }]
  }

  const sections: ChunkSection[] = []
  let currentBlocks: StructuredBlock[] = []

  for (const block of blocks) {
    if (isSectionBoundaryHeading(block, sectionHeadingLevel) && shouldStartNewSection(currentBlocks, sectionHeadingLevel)) {
      sections.push({ blocks: currentBlocks })
      currentBlocks = []
    }

    currentBlocks.push(block)
  }

  if (currentBlocks.length > 0) {
    sections.push({ blocks: currentBlocks })
  }

  return sections
}

/** 只有标题、没有正文的章节，优先并到同页相邻章节；没有同页邻居就独立保留。 */
export function mergeOrphanHeadingSections(sections: ChunkSection[]): ChunkSection[] {
  const merged: ChunkSection[] = []

  for (let index = 0; index < sections.length; index += 1) {
    const section = sections[index]
    if (!section.blocks.every(isHeadingBlock)) {
      merged.push(section)
      continue
    }

    const pageNumber = section.blocks[0]?.pageNumber
    const previous = merged[merged.length - 1]
    const next = sections[index + 1]
    if (previous?.blocks.at(-1)?.pageNumber === pageNumber) {
      previous.blocks.push(...section.blocks)
    } else if (next?.blocks[0]?.pageNumber === pageNumber) {
      next.blocks.unshift(...section.blocks)
    } else {
      merged.push(section)
    }
  }

  return merged
}

/** 解析器给出整页 OCR 或长段落时，长度配置仍应生效。 */
export function splitOversizedBlocks(blocks: StructuredBlock[], targetChars: number): StructuredBlock[] {
  return blocks.flatMap((block) => {
    const content = block.content.trim()
    if (content.length <= targetChars || block.blockType === 'ocr_image' || block.blockType === 'vlm_page') {
      return block
    }

    const parts: StructuredBlock[] = []
    const partCount = Math.ceil(content.length / targetChars)
    const partLength = Math.ceil(content.length / partCount)
    for (let start = 0; start < content.length; start += partLength) {
      const text = content.slice(start, start + partLength)
      parts.push({
        ...block,
        content: text,
        startOffset: block.startOffset === undefined ? undefined : block.startOffset + start,
        endOffset: block.startOffset === undefined ? undefined : block.startOffset + start + text.length
      })
    }
    return parts
  })
}

export function isHeadingBlock(block: StructuredBlock): boolean {
  return block.blockType === 'heading'
}

function resolveSectionHeadingLevel(blocks: StructuredBlock[]): number | null {
  const headingLevels = blocks
    .filter(isHeadingBlock)
    .map((block) => resolveHeadingLevel(block))
    .filter((level): level is number => level !== null)

  if (headingLevels.length === 0) {
    return null
  }

  const nonRootHeadingLevels = headingLevels.filter((level) => level > 1)
  if (nonRootHeadingLevels.length > 0) {
    return Math.min(...nonRootHeadingLevels)
  }

  return Math.min(...headingLevels)
}

function shouldStartNewSection(blocks: StructuredBlock[], sectionHeadingLevel: number): boolean {
  return blocks.some((block) => {
    if (!isHeadingBlock(block)) {
      return true
    }

    return resolveHeadingLevel(block) === sectionHeadingLevel
  })
}

function isSectionBoundaryHeading(block: StructuredBlock, sectionHeadingLevel: number): boolean {
  return isHeadingBlock(block) && resolveHeadingLevel(block) === sectionHeadingLevel
}

/** 标题层级：解析器给了就用，没给就退回 sectionPath 深度，最少算 1 级。 */
export function resolveHeadingLevel(block: StructuredBlock): number | null {
  if (!isHeadingBlock(block)) {
    return null
  }

  if (typeof block.level === 'number' && Number.isFinite(block.level)) {
    return block.level
  }

  return block.sectionPath.length > 0 ? block.sectionPath.length : 1
}
