/**
 * 负责：chunk 生成的编排——章节切分 → 章节内按长度兜底装箱 → 同页小块再打包，产出 chunk 草稿。
 * 不负责：结构切分的实现（见 .section）、块渲染与 overlap 回带（见 .draft）。
 * 被谁调用：knowledge-document.service 的重建流程、knowledge-chunk-builder 测试。
 *
 * 契约：ChunkDraft 与 buildChunksFromBlocks 的导出位置不变，调用方与测试按原路径引用。
 */

import type { StructureAwareChunkConfig } from '@kore/share-type'

import type { StructuredBlock } from './knowledge-document.parser.js'
import {
  buildBlockText,
  calculateBlocksLength,
  createChunkDraft,
  createOverlapSeed,
  hasStandalonePageEvidenceBlock,
  isIndexableBlock,
  isStandalonePageEvidenceBlock,
  type ChunkDraft
} from './knowledge-chunk-builder.draft.js'
import {
  mergeOrphanHeadingSections,
  splitBlocksBySection,
  splitOversizedBlocks
} from './knowledge-chunk-builder.section.js'

export type { ChunkDraft } from './knowledge-chunk-builder.draft.js'

// 按结构优先、长度兜底的规则生成 chunk 草稿。
export function buildChunksFromBlocks(
  blocks: StructuredBlock[],
  config: StructureAwareChunkConfig
): ChunkDraft[] {
  const drafts = mergeOrphanHeadingSections(splitBlocksBySection(blocks)).flatMap((section) =>
    buildChunksWithinSection(section.blocks, config)
  )
  return packAdjacentSmallChunks(drafts, config)
}

// 章节边界优先保留；同页小章节继续组合，避免标题和图表说明各自成为碎片。
function packAdjacentSmallChunks(
  drafts: ChunkDraft[],
  config: StructureAwareChunkConfig
): ChunkDraft[] {
  if (drafts.length < 2) {
    return drafts
  }

  const packed: ChunkDraft[] = []
  let current = drafts[0]

  for (const next of drafts.slice(1)) {
    const merged = createChunkDraft([...current.blocks, ...next.blocks])
    if (canPackTogether(current, next, merged, config)) {
      current = merged
    } else {
      packed.push(current)
      current = next
    }
  }

  packed.push(current)
  return packed
}

function canPackTogether(
  current: ChunkDraft,
  next: ChunkDraft,
  merged: ChunkDraft,
  config: StructureAwareChunkConfig
): boolean {
  if (hasStandalonePageEvidenceBlock(current.blocks) || hasStandalonePageEvidenceBlock(next.blocks)) {
    return false
  }

  if (current.content.length >= config.targetChars || merged.content.length > config.maxChars) {
    return false
  }

  const currentPage = resolveSinglePage(current.blocks)
  const nextPage = resolveSinglePage(next.blocks)
  /* md/txt 没有页码。原实现要求「必须同页」才打包，于是这类文档里每个 ## 小节各自成块，
     实测 900 字的文档会被切成 5 个 40~60 字的碎片——embedding 语义几乎为空，检索必然差。
     无页码时改为按长度打包，章节信息由 chunk 头与 sectionPath 保留。 */
  if (currentPage === undefined && nextPage === undefined) {
    return true
  }

  return currentPage !== undefined && currentPage === nextPage
}

function resolveSinglePage(blocks: StructuredBlock[]): number | undefined {
  const pages = new Set(blocks.map((block) => block.pageNumber).filter((page) => page !== undefined))
  return pages.size === 1 ? [...pages][0] : undefined
}

function buildChunksWithinSection(
  blocks: StructuredBlock[],
  config: StructureAwareChunkConfig
): ChunkDraft[] {
  const drafts: ChunkDraft[] = []
  let currentBlocks: StructuredBlock[] = []
  let currentLength = 0
  let pendingMetadataBlocks: StructuredBlock[] = []

  for (const block of splitOversizedBlocks(blocks, config.targetChars)) {
    if (isStandalonePageEvidenceBlock(block)) {
      if (currentBlocks.length > 0) {
        drafts.push(createChunkDraft(currentBlocks))
        currentBlocks = []
        currentLength = 0
      }
      drafts.push(createChunkDraft([...pendingMetadataBlocks, block]))
      pendingMetadataBlocks = []
      continue
    }

    if (!isIndexableBlock(block)) {
      pendingMetadataBlocks.push(block)
      continue
    }

    const blockText = buildBlockText(block)
    const blockLength = blockText.length
    if (!blockLength) {
      continue
    }

    if (currentBlocks.length > 0 && shouldFlushCurrentChunk(currentLength, blockLength, config)) {
      drafts.push(createChunkDraft(currentBlocks))
      const overlapChars = Math.min(config.overlapChars, config.maxChars - blockLength)
      currentBlocks = createOverlapSeed(currentBlocks, block, overlapChars)
      currentLength = calculateBlocksLength(currentBlocks)
    }

    currentBlocks.push(...pendingMetadataBlocks, block)
    pendingMetadataBlocks = []
    currentLength += blockLength
  }

  if (currentBlocks.length > 0) {
    currentBlocks.push(...pendingMetadataBlocks)
    drafts.push(createChunkDraft(currentBlocks))
  } else if (drafts.length > 0 && pendingMetadataBlocks.length > 0) {
    drafts[drafts.length - 1].blocks.push(...pendingMetadataBlocks)
  }

  return mergeSmallTrailingChunk(drafts, config)
}

// 长度判断只负责同一 section 内部的兜底拆分。
function shouldFlushCurrentChunk(
  currentLength: number,
  nextBlockLength: number,
  config: StructureAwareChunkConfig
): boolean {
  if (currentLength >= config.targetChars) {
    return true
  }

  return currentLength + nextBlockLength > config.maxChars
}

// 小尾块只会在同一个 section 内合并，不再跨章节回并。
function mergeSmallTrailingChunk(
  drafts: ChunkDraft[],
  config: StructureAwareChunkConfig
): ChunkDraft[] {
  if (drafts.length < 2) {
    return drafts
  }

  const lastDraft = drafts[drafts.length - 1]
  if (lastDraft.content.length >= config.minChars) {
    return drafts
  }

  const previousDraft = drafts[drafts.length - 2]
  const mergedDraft = createChunkDraft([...previousDraft.blocks, ...lastDraft.blocks])
  return mergedDraft.content.length <= config.maxChars
    ? [...drafts.slice(0, -2), mergedDraft]
    : drafts
}
