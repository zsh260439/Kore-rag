/**
 * 去重的唯一实现：保序、保留第一次出现的元素。
 * 负责：按「归一化键」判定重复，键怎么算由调用方给。
 * 不负责：归一化本身（见 common/text/normalize），也不做排序。
 * 调用方：knowledge pipeline 的词表与候选合并、workspace chat 的引用列表。
 */

export type KeyOf<T> = (value: T) => string

/** 按自定义键去重，返回原值（不做 trim，调用方自己决定拿什么当值）。 */
export function dedupeByKey<T>(values: readonly T[], keyOf: KeyOf<T>): T[] {
  const seen = new Set<string>()
  const result: T[] = []

  for (const value of values) {
    const key = keyOf(value)
    if (seen.has(key)) {
      continue
    }

    seen.add(key)
    result.push(value)
  }

  return result
}

/** 字符串去重：trim、丢空串、大小写不敏感，返回 trim 后的值。 */
export function uniqueStrings(values: readonly string[]): string[] {
  return dedupeByKey(
    values.map((value) => value.trim()).filter(Boolean),
    (value) => value.toLowerCase()
  )
}

/** 字符串去重：trim、丢空串、区分大小写。用于编号类必须逐字一致的场景。 */
export function uniqueTrimmedStrings(values: readonly string[]): string[] {
  return dedupeByKey(values.map((value) => value.trim()).filter(Boolean), (value) => value)
}
