/**
 * 文本归一化的唯一实现。
 * 负责：NFKC 折叠、空白压缩、大小写、中文标点与引号归位——全仓库只此一份。
 * 不负责：分词、断句、语义判断（那些属于 query-understanding 的词表）。
 * 调用方：knowledge pipeline 各阶段、workspace chat、agent。
 */

/** NFKC 折叠：全角转半角、兼容字符统一。所有归一化的第一步。 */
export function toNfkc(value: string): string {
  return value.normalize('NFKC')
}

/** 压空白 + trim，保留大小写。用于要展示给人看的单行文本。 */
export function compactWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** 单行化：NFKC + 压空白 + trim。 */
export function singleLine(value: string): string {
  return compactWhitespace(toNfkc(value))
}

/**
 * 单行化「可能是任何东西」的值：模型输出、库里的 JSON 字段都用它收口。
 * 非字符串一律给空串——这里是边界，值得防御。
 */
export function singleLineOrEmpty(value: unknown): string {
  return typeof value === 'string' ? compactWhitespace(value) : ''
}

/** 单行 + 小写。术语比对的主力形态（保留词间空格，便于按词切分）。 */
export function lowerSingleLine(value: string): string {
  return singleLine(value).toLowerCase()
}

/**
 * 比对键：NFKC + 小写 + 抹掉所有空白。
 * 「同一句话写法不同」在匹配时必须等价，所以空白一律不要。
 */
export function compactKey(value: string): string {
  return toNfkc(value).toLowerCase().replace(/\s+/g, '')
}

/**
 * 中文标点与弯引号归位：检索前把标点换成空格或半角等价物。
 *
 * 注意顺序：NFKC 会把全角 `，；：` 折成半角 `,;:`、把弯引号折成 `"`，
 * 所以这里必须同时覆盖全角与半角两种形态，否则后半段永远匹配不到。
 * 句号 `.` 不在替换范围内——那会破坏小数点与版本号。
 */
const PUNCTUATION_REPLACEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/[“”"]/g, '"'],
  [/[‘’]/g, "'"],
  [/[，、；：,;:]/g, ' '],
  [/[。！？]/g, ' ']
]

/**
 * 检索用查询归一化：先归位标点，再压空白。
 * lower=true 用于「大小写不敏感」的匹配位（例如精确字段比对）。
 */
export function normalizeQueryText(value: string, options: { lower?: boolean } = {}): string {
  let result = toNfkc(value)
  for (const [pattern, replacement] of PUNCTUATION_REPLACEMENTS) {
    result = result.replace(pattern, replacement)
  }

  result = compactWhitespace(result)
  return options.lower ? result.toLowerCase() : result
}

/** 去掉扩展名：`报告.V2.PDF` → `报告.V2`。 */
export function stripExtension(value: string): string {
  return value.replace(/\.[a-z0-9]+$/i, '')
}
