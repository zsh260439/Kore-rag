/**
 * 负责：有序列表标记的生成——按 numId 维护层级计数器，把 lvlText 的 `%N` 渲染成 1 / a / IV 等文本。
 * 不负责：numbering.xml 的解析与段落判定（见 knowledge-document.docx-numbering）。
 * 被谁调用：knowledge-document.docx-numbering 的 resolveDocxParagraphListInfo。
 */

// ===== 1. 类型 =====

export type DocxNumberLevelDefinition = {
  level: number
  format: string
  text: string
  start: number
}

/** 每个 numId 一条计数器数组，下标即 ilvl。 */
export type DocxListState = Map<string, number[]>

// ===== 2. 计数器 =====

/** 推进该 numId 的计数器，把 lvlText 里的 `%N` 换成对应层级的序号。 */
export function buildOrderedListMarker(
  numId: string,
  ilvl: number,
  levelDefinitions: Map<number, DocxNumberLevelDefinition> | undefined,
  numberingState: DocxListState
): string {
  const counters = [...(numberingState.get(numId) ?? [])]
  const currentDefinition = levelDefinitions?.get(ilvl) || {
    level: ilvl,
    format: 'decimal',
    text: `%${ilvl + 1}.`,
    start: 1
  }

  for (let index = ilvl + 1; index < counters.length; index += 1) {
    counters[index] = 0
  }

  if (!counters[ilvl]) {
    counters[ilvl] = currentDefinition.start
  } else {
    counters[ilvl] += 1
  }

  numberingState.set(numId, counters)

  return (currentDefinition.text || `%${ilvl + 1}.`).replace(/%(\d+)/g, (_, token) => {
    const targetLevel = Number(token) - 1
    const targetDefinition = levelDefinitions?.get(targetLevel)
    const targetValue = counters[targetLevel] || targetDefinition?.start || 1
    return formatListCounterValue(targetValue, targetDefinition?.format || 'decimal')
  })
}

// ===== 3. 数字格式 =====

function formatListCounterValue(value: number, format: string): string {
  if (format === 'lowerLetter') {
    return formatAlphabetCounter(value, false)
  }

  if (format === 'upperLetter') {
    return formatAlphabetCounter(value, true)
  }

  if (format === 'lowerRoman') {
    return formatRomanCounter(value).toLowerCase()
  }

  if (format === 'upperRoman') {
    return formatRomanCounter(value)
  }

  return String(value)
}

/** 1 → a / A 的进位制（26 进制，无 0）。 */
function formatAlphabetCounter(value: number, uppercase: boolean): string {
  let current = Math.max(value, 1)
  let result = ''

  while (current > 0) {
    current -= 1
    result = String.fromCharCode(65 + (current % 26)) + result
    current = Math.floor(current / 26)
  }

  return uppercase ? result : result.toLowerCase()
}

function formatRomanCounter(value: number): string {
  const symbols: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I']
  ]
  let current = Math.max(value, 1)
  let result = ''

  for (const [unit, symbol] of symbols) {
    while (current >= unit) {
      result += symbol
      current -= unit
    }
  }

  return result
}
