/**
 * 负责：分块配置的解析与数值收敛（JSON 解析、上下界夹取）。
 * 不负责：分块本身的实现（见 knowledge-chunk-builder）与文档编排（见 knowledge-document.service）。
 * 被谁调用：knowledge-document.service。
 */

import { DEFAULT_STRUCTURE_AWARE_CHUNK_CONFIG } from '@kore/share-type'
import type { StructureAwareChunkConfig } from '@kore/share-type'

/** 把 DTO 里的 JSON 字符串解析成分块配置；非法 JSON 直接 400。 */
export function parseChunkConfig(value?: string): StructureAwareChunkConfig | undefined {
  if (!value?.trim()) {
    return undefined
  }
  try {
    return JSON.parse(value) as StructureAwareChunkConfig
  } catch {
    throw new Error('chunkConfig must be valid JSON')
  }
}

/**
 * 收敛分块配置：先夹出合理的 maxChars，再让 target ≤ max、min ≤ target、overlap ≤ min/2。
 * 顺序不能换，否则会把上限顶回去。
 */
export function normalizeChunkConfig(
  value?: Partial<StructureAwareChunkConfig> | Record<string, unknown> | null
): StructureAwareChunkConfig {
  const maxChars = positiveInteger(value?.maxChars, DEFAULT_STRUCTURE_AWARE_CHUNK_CONFIG.maxChars)
  const targetChars = Math.min(
    positiveInteger(value?.targetChars, DEFAULT_STRUCTURE_AWARE_CHUNK_CONFIG.targetChars),
    maxChars
  )
  const minChars = Math.min(
    positiveInteger(value?.minChars, DEFAULT_STRUCTURE_AWARE_CHUNK_CONFIG.minChars),
    targetChars
  )

  return {
    targetChars,
    maxChars,
    minChars,
    overlapChars: Math.min(
      nonNegativeInteger(value?.overlapChars, DEFAULT_STRUCTURE_AWARE_CHUNK_CONFIG.overlapChars),
      Math.floor(minChars / 2)
    )
  }
}

/** 正整数收敛：非法值一律回落到 fallback。 */
function positiveInteger(value: unknown, fallback: number): number {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback
}

/** 非负整数收敛（overlap 允许 0）。 */
function nonNegativeInteger(value: unknown, fallback: number): number {
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : fallback
}
