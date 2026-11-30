/**
 * 负责：把一组块渲染成一个 chunk 草稿——section 路径、chunk 头、块正文、overlap 回带、长度统计。
 * 不负责：怎么切块、怎么打包、什么时候 flush（见 .section 与主文件）。
 * 被谁调用：knowledge-chunk-builder 主文件。
 */

import type { StructuredBlock } from './knowledge-document.parser.js'
import { isHeadingBlock } from './knowledge-chunk-builder.section.js'

export type ChunkDraft = {
  content: string
  blocks: StructuredBlock[]
  sectionPath: string[]
}

export function createChunkDraft(blocks: StructuredBlock[]): ChunkDraft {
  const sectionPath = resolveSharedSectionPath(blocks)
  const header = buildChunkHeader(blocks, sectionPath)
  const body = blocks
    .map((block) => buildBlockBody(block, sectionPath, header))
    .filter(Boolean)
    .join('\n\n')
    .trim()

  return {
    content: [header, body].filter(Boolean).join('\n\n').trim(),
    blocks,
    sectionPath
  }
}

/** 路径信息只在 chunk 头里保留一次，并优先选择当前 chunk 真正对应的 section 标题。 */
function buildChunkHeader(blocks: StructuredBlock[], sectionPath: string[]): string {
  const firstBlock = blocks[0]
  if (firstBlock && isHeadingBlock(firstBlock)) {
    return (firstBlock.title || firstBlock.content).trim()
  }

  if (blocks.some(isHeadingBlock)) {
    return ''
  }

  const normalizedPath = sectionPath.map((item) => item.trim()).filter(Boolean)
  if (normalizedPath.length === 0) {
    return ''
  }

  return normalizedPath[normalizedPath.length - 1]
}

function buildBlockBody(block: StructuredBlock, sharedSectionPath: string[], headerTitle: string): string {
  if (!isIndexableBlock(block)) {
    return ''
  }

  const text = block.content.trim()
  if (!text) {
    return ''
  }

  if (shouldOmitHeadingFromBody(block, sharedSectionPath, headerTitle)) {
    return ''
  }

  return text
}

/** 解析器可显式标记某块不参与索引（纯图号、临时标识符、图片文件名）。 */
export function isIndexableBlock(block: StructuredBlock): boolean {
  return block.metadata?.indexable !== false
}

export function isStandalonePageEvidenceBlock(block: StructuredBlock): boolean {
  return block.blockType === 'vlm_page'
}

export function hasStandalonePageEvidenceBlock(blocks: StructuredBlock[]): boolean {
  return blocks.some(isStandalonePageEvidenceBlock)
}

/** 标题已经在 chunk 头里表达过，就不再重复写一遍同样的正文。 */
function shouldOmitHeadingFromBody(
  block: StructuredBlock,
  sharedSectionPath: string[],
  headerTitle: string
): boolean {
  if (!isHeadingBlock(block) || sharedSectionPath.length === 0) {
    return false
  }

  const headingText = (block.title || block.content).trim()
  if (!headingText) {
    return false
  }

  if (headingText === headerTitle) {
    return true
  }

  if (block.sectionPath.length > sharedSectionPath.length) {
    return false
  }

  return (
    headingText === sharedSectionPath[block.sectionPath.length - 1] &&
    isPathPrefix(block.sectionPath, sharedSectionPath)
  )
}

function resolveSharedSectionPath(blocks: StructuredBlock[]): string[] {
  if (blocks.length === 0) {
    return []
  }

  const [firstBlock, ...restBlocks] = blocks
  const shared = [...firstBlock.sectionPath]

  for (const block of restBlocks) {
    while (shared.length > 0 && !isPathPrefix(shared, block.sectionPath)) {
      shared.pop()
    }
  }

  return shared
}

function isPathPrefix(prefix: string[], fullPath: string[]): boolean {
  if (prefix.length > fullPath.length) {
    return false
  }

  return prefix.every((item, index) => item === fullPath[index])
}

/** overlap 只回带正文块，不把标题噪音再次塞进新 chunk 开头。 */
export function createOverlapSeed(
  blocks: StructuredBlock[],
  nextBlock: StructuredBlock,
  overlapChars: number
): StructuredBlock[] {
  if (overlapChars <= 0 || blocks.length === 0) {
    return []
  }

  const previousPage = blocks[blocks.length - 1].pageNumber
  if (previousPage !== undefined && nextBlock.pageNumber !== previousPage) {
    return []
  }

  const seed: StructuredBlock[] = []
  let length = 0

  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    const block = blocks[index]
    if (isHeadingBlock(block) || !isIndexableBlock(block)) {
      continue
    }

    const blockText = buildBlockText(block)
    const remaining = overlapChars - length
    const start = Math.max(0, blockText.length - remaining)
    seed.unshift({
      ...block,
      content: blockText.slice(start),
      startOffset: block.startOffset === undefined ? undefined : block.startOffset + start
    })
    length += blockText.length - start
    if (length >= overlapChars) {
      break
    }
  }

  return seed
}

export function buildBlockText(block: StructuredBlock): string {
  return isIndexableBlock(block) ? block.content.trim() : ''
}

export function calculateBlocksLength(blocks: StructuredBlock[]): number {
  return blocks.reduce((total, block) => total + buildBlockText(block).length, 0)
}
