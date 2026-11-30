/**
 * 负责：docx 编号表——解析 word/numbering.xml，并把段落 numPr 判成「无序 / 有序（带序号）」列表信息。
 * 不负责：样式与标题（见 docx-styles）、序号文本的渲染（见 docx-list-marker）。
 * 被谁调用：knowledge-document.docx-context（建表）、docx-blocks（取列表信息）。
 */

import { buildOrderedListMarker, type DocxListState, type DocxNumberLevelDefinition } from './knowledge-document.docx-list-marker.js'
import { findElementsByName, findFirstChildElement, getAttributeValue, getChildElements, matchesElementName } from './knowledge-document.docx-xml.js'

// ===== 1. 类型 =====

export type DocxNumberingDefinition = {
  abstractLevels: Map<string, Map<number, DocxNumberLevelDefinition>>
  numToAbstract: Map<string, string>
}

export type DocxListInfo = {
  numId: string
  ilvl: number
  marker: string
  listType: 'ordered' | 'bullet'
}

// ===== 2. 编号表 =====

export function parseDocxNumbering(numberingXml: Document | null): DocxNumberingDefinition {
  const definition: DocxNumberingDefinition = {
    abstractLevels: new Map(),
    numToAbstract: new Map()
  }

  if (!numberingXml?.documentElement) {
    return definition
  }

  for (const abstractNumElement of findElementsByName(numberingXml.documentElement, 'abstractNum')) {
    const abstractNumId = getAttributeValue(abstractNumElement, 'abstractNumId')
    if (!abstractNumId) {
      continue
    }

    const levels = new Map<number, DocxNumberLevelDefinition>()
    for (const levelElement of getChildElements(abstractNumElement).filter((item) => matchesElementName(item, 'lvl'))) {
      const level = Number(getAttributeValue(levelElement, 'ilvl') || 0)
      const format = getAttributeValue(findFirstChildElement(levelElement, 'numFmt'), 'val') || 'bullet'
      const text = getAttributeValue(findFirstChildElement(levelElement, 'lvlText'), 'val') || '%1.'
      const start = Number(getAttributeValue(findFirstChildElement(levelElement, 'start'), 'val') || 1)
      levels.set(level, {
        level,
        format,
        text,
        start
      })
    }

    definition.abstractLevels.set(abstractNumId, levels)
  }

  for (const numElement of findElementsByName(numberingXml.documentElement, 'num')) {
    const numId = getAttributeValue(numElement, 'numId')
    const abstractNumId = getAttributeValue(findFirstChildElement(numElement, 'abstractNumId'), 'val')
    if (numId && abstractNumId) {
      definition.numToAbstract.set(numId, abstractNumId)
    }
  }

  return definition
}

// ===== 3. 段落 → 列表信息 =====

/** 段落有 numPr 才算列表：bullet 给 `-`，其余按编号定义算序号。 */
export function resolveDocxParagraphListInfo(
  paragraphElement: Element,
  numbering: DocxNumberingDefinition,
  numberingState: DocxListState
): DocxListInfo | null {
  const paragraphProperties = findFirstChildElement(paragraphElement, 'pPr')
  const numProperties = findFirstChildElement(paragraphProperties, 'numPr')
  if (!numProperties) {
    return null
  }

  const numId = getAttributeValue(findFirstChildElement(numProperties, 'numId'), 'val')
  if (!numId) {
    return null
  }

  const ilvl = Number(getAttributeValue(findFirstChildElement(numProperties, 'ilvl'), 'val') || 0)
  const abstractNumId = numbering.numToAbstract.get(numId)
  const levelDefinitions = abstractNumId ? numbering.abstractLevels.get(abstractNumId) : undefined
  const levelDefinition = levelDefinitions?.get(ilvl) || {
    level: ilvl,
    format: 'bullet',
    text: '%1.',
    start: 1
  }

  if (levelDefinition.format === 'bullet') {
    return {
      numId,
      ilvl,
      marker: '-',
      listType: 'bullet'
    }
  }

  return {
    numId,
    ilvl,
    marker: buildOrderedListMarker(numId, ilvl, levelDefinitions, numberingState),
    listType: 'ordered'
  }
}
