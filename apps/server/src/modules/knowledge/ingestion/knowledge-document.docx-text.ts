/**
 * 负责：docx 的文本抽取——段落内联内容（含 tab/换行/软连字符）与表格单元格文本。
 * 不负责：样式/编号判定（见 docx-styles、docx-numbering），也不负责组织块。
 * 被谁调用：knowledge-document.docx-blocks。
 */

import { getChildElements, matchesElementName } from './knowledge-document.docx-xml.js'

// ===== 1. 归一化 =====

/** 只收掉行尾空白、连续空格与多余空行，保留换行结构（表格里靠它分行）。 */
function normalizeDocxText(value: string): string {
  return value
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// ===== 2. 内联文本 =====

/** 递归收集 run 里的可见字符：w:t 正文、tab、br/cr、noBreakHyphen。 */
function collectDocxInlineText(node: Node, parts: string[]): void {
  if (node.nodeType === 3) {
    parts.push(node.nodeValue || '')
    return
  }

  if (node.nodeType !== 1) {
    return
  }

  const element = node as Element

  if (matchesElementName(element, 't')) {
    parts.push(element.textContent || '')
    return
  }

  if (matchesElementName(element, 'tab')) {
    parts.push('\t')
    return
  }

  if (matchesElementName(element, 'br') || matchesElementName(element, 'cr')) {
    parts.push('\n')
    return
  }

  if (matchesElementName(element, 'noBreakHyphen')) {
    parts.push('-')
    return
  }

  for (const child of Array.from({ length: node.childNodes.length }, (_, index) => node.childNodes[index])) {
    collectDocxInlineText(child, parts)
  }
}

export function extractDocxParagraphText(paragraphElement: Element): string {
  const parts: string[] = []
  collectDocxInlineText(paragraphElement, parts)
  return normalizeDocxText(parts.join(''))
}

// ===== 3. 单元格文本 =====

/** 单元格：段落逐行，嵌套表格压成 `a | b` 的多行文本。 */
export function extractDocxTableCellText(cellElement: Element): string {
  const parts: string[] = []

  for (const child of getChildElements(cellElement)) {
    if (matchesElementName(child, 'p')) {
      const paragraphText = extractDocxParagraphText(child)
      if (paragraphText) {
        parts.push(paragraphText)
      }
      continue
    }

    if (matchesElementName(child, 'tbl')) {
      const nestedRows = getChildElements(child)
        .filter((item) => matchesElementName(item, 'tr'))
        .map((row) =>
          getChildElements(row)
            .filter((item) => matchesElementName(item, 'tc'))
            .map((cell) => extractDocxTableCellText(cell))
            .join(' | ')
        )
        .filter(Boolean)
        .join('\n')

      if (nestedRows) {
        parts.push(nestedRows)
      }
    }
  }

  return normalizeDocxText(parts.join('\n'))
}
