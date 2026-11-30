/**
 * 负责：docx 正文块的产生——段落（标题/列表项/正文）与表格（含合并单元格统计）。
 * 不负责：样式表、编号表的解析（见 docx-styles、docx-numbering），也不负责图片 OCR。
 * 被谁调用：knowledge-document.docx（正文遍历）。
 */

import { pushStructuredBlock } from './knowledge-document.block-sink.js'
import type { DocxParseContext } from './knowledge-document.docx-context.js'
import {
  resolveDocxParagraphHeadingLevel,
  resolveDocxParagraphStyleId
} from './knowledge-document.docx-styles.js'
import { resolveDocxParagraphListInfo } from './knowledge-document.docx-numbering.js'
import { extractDocxParagraphText, extractDocxTableCellText } from './knowledge-document.docx-text.js'
import { findFirstChildElement, getAttributeValue, getChildElements, matchesElementName } from './knowledge-document.docx-xml.js'

// ===== 1. 表格形状 =====

type DocxTableCell = {
  text: string
  colSpan: number
  vMerge: string | null
}

type DocxTableShape = {
  rows: DocxTableCell[][]
  columnCount: number
  mergedCellCount: number
}

// ===== 2. 段落 =====

/** 一段文字按标题 / 列表项 / 正文三选一写入，标题会推进 headingStack。 */
export function parseDocxParagraph(paragraphElement: Element, context: DocxParseContext): void {
  const text = extractDocxParagraphText(paragraphElement)
  if (!text) {
    return
  }

  const styleId = resolveDocxParagraphStyleId(paragraphElement)
  const headingLevel = resolveDocxParagraphHeadingLevel(paragraphElement, styleId, context.styles)
  const listInfo = resolveDocxParagraphListInfo(paragraphElement, context.numbering, context.numberingState)

  if (headingLevel) {
    context.headingStack.splice(Math.max(headingLevel - 1, 0))
    context.headingStack[headingLevel - 1] = text
    pushStructuredBlock(context, {
      blockType: 'heading',
      content: text,
      title: text,
      level: headingLevel,
      sectionPath: context.headingStack.filter(Boolean),
      metadata: {
        styleId
      }
    })
    return
  }

  const sectionPath = context.headingStack.filter(Boolean)

  if (listInfo) {
    pushStructuredBlock(context, {
      blockType: 'list_item',
      content: `${listInfo.marker} ${text}`.trim(),
      sectionPath,
      metadata: {
        styleId,
        listType: listInfo.listType,
        numId: listInfo.numId,
        ilvl: listInfo.ilvl
      }
    })
    return
  }

  pushStructuredBlock(context, {
    blockType: 'paragraph',
    content: text,
    sectionPath,
    metadata: {
      styleId
    }
  })
}

// ===== 3. 表格 =====

/** 读表格形状：每行的单元格文本、跨列数、纵向合并标记。 */
function readDocxTableShape(tableElement: Element): DocxTableShape {
  const rows: DocxTableCell[][] = []
  let columnCount = 0
  let mergedCellCount = 0

  for (const rowElement of getChildElements(tableElement).filter((item) => matchesElementName(item, 'tr'))) {
    const rowCells: DocxTableCell[] = []

    for (const cellElement of getChildElements(rowElement).filter((item) => matchesElementName(item, 'tc'))) {
      const cellProperties = findFirstChildElement(cellElement, 'tcPr')
      const gridSpan = Number(getAttributeValue(findFirstChildElement(cellProperties, 'gridSpan'), 'val') || 1)
      const verticalMergeElement = findFirstChildElement(cellProperties, 'vMerge')
      const verticalMergeValue = verticalMergeElement ? getAttributeValue(verticalMergeElement, 'val') || 'continue' : null

      if (gridSpan > 1 || verticalMergeValue) {
        mergedCellCount += 1
      }

      rowCells.push({
        text: extractDocxTableCellText(cellElement),
        colSpan: gridSpan,
        vMerge: verticalMergeValue
      })
    }

    const visualColumns = rowCells.reduce((total, cell) => total + Math.max(cell.colSpan, 1), 0)
    columnCount = Math.max(columnCount, visualColumns)
    rows.push(rowCells)
  }

  return { rows, columnCount, mergedCellCount }
}

/** 表格正文：单元格之间 ` | `，行之间换行。 */
function buildDocxTableContent(rows: DocxTableCell[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => cell.text || ' ')
        .join(' | ')
        .trim()
    )
    .filter(Boolean)
    .join('\n')
    .trim()
}

export function parseDocxTable(tableElement: Element, context: DocxParseContext): void {
  const { rows, columnCount, mergedCellCount } = readDocxTableShape(tableElement)
  const tableContent = buildDocxTableContent(rows)

  if (!tableContent) {
    return
  }

  pushStructuredBlock(context, {
    blockType: 'table',
    content: tableContent,
    sectionPath: context.headingStack.filter(Boolean),
    metadata: {
      rowCount: rows.length,
      columnCount,
      mergedCellCount,
      rows
    }
  })
}
