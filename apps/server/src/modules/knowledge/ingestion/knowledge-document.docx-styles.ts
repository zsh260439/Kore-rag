/**
 * 负责：docx 样式体系——解析 word/styles.xml，并把段落样式沿 basedOn 链解析成标题级别。
 * 不负责：编号/列表（见 docx-numbering）、块的组织（见 docx-blocks）。
 * 被谁调用：knowledge-document.docx-context（建表）、docx-blocks（查段落级别）。
 */

import { findElementsByName, findFirstChildElement, getAttributeValue } from './knowledge-document.docx-xml.js'

// ===== 1. 类型 =====

export type DocxStyleDefinition = {
  styleId: string
  name: string
  basedOnId?: string
  headingLevel?: number
}

// ===== 2. 样式表 =====

export function parseDocxStyles(stylesXml: Document | null): Map<string, DocxStyleDefinition> {
  const styles = new Map<string, DocxStyleDefinition>()

  if (!stylesXml?.documentElement) {
    return styles
  }

  for (const styleElement of findElementsByName(stylesXml.documentElement, 'style')) {
    const styleId = getAttributeValue(styleElement, 'styleId')
    if (!styleId) {
      continue
    }

    const styleType = getAttributeValue(styleElement, 'type')
    if (styleType && styleType !== 'paragraph') {
      continue
    }

    const styleName = getAttributeValue(findFirstChildElement(styleElement, 'name'), 'val') || styleId
    const outlineElement = findFirstChildElement(findFirstChildElement(styleElement, 'pPr'), 'outlineLvl')
    styles.set(styleId, {
      styleId,
      name: styleName,
      basedOnId: getAttributeValue(findFirstChildElement(styleElement, 'basedOn'), 'val') || undefined,
      headingLevel: resolveHeadingLevelFromStyle(styleId, styleName, outlineElement)
    })
  }

  return styles
}

// ===== 3. 标题级别 =====

/** 样式自带的级别：先看 outlineLvl，再看样式名里的 heading N / title。 */
function resolveHeadingLevelFromStyle(
  styleId: string,
  styleName: string,
  outlineElement: Element | null
): number | undefined {
  const outlineValue = getAttributeValue(outlineElement, 'val')
  if (outlineValue !== null) {
    return Number(outlineValue) + 1
  }

  const styleKey = `${styleId} ${styleName}`.toLowerCase()
  const headingMatch = styleKey.match(/heading\s*([1-6])/)
  if (headingMatch) {
    return Number(headingMatch[1])
  }

  if (styleKey.includes('title')) {
    return 1
  }

  return undefined
}

/** 段落样式 id：段落属性 pPr 下的 pStyle。 */
export function resolveDocxParagraphStyleId(paragraphElement: Element): string | undefined {
  const paragraphProperties = findFirstChildElement(paragraphElement, 'pPr')
  const styleElement = findFirstChildElement(paragraphProperties, 'pStyle')
  return getAttributeValue(styleElement, 'val') || undefined
}

/** 段落自己的 outlineLvl 优先，其次沿样式 basedOn 链向上找。 */
export function resolveDocxParagraphHeadingLevel(
  paragraphElement: Element,
  styleId: string | undefined,
  styles: Map<string, DocxStyleDefinition>
): number | undefined {
  const paragraphProperties = findFirstChildElement(paragraphElement, 'pPr')
  const outlineElement = findFirstChildElement(paragraphProperties, 'outlineLvl')
  const outlineValue = getAttributeValue(outlineElement, 'val')
  if (outlineValue !== null) {
    return Number(outlineValue) + 1
  }

  return styleId ? resolveInheritedDocxHeadingLevel(styleId, styles, new Set()) : undefined
}

/** 沿 basedOn 向上继承级别；visited 防止样式表里出现环。 */
function resolveInheritedDocxHeadingLevel(
  styleId: string,
  styles: Map<string, DocxStyleDefinition>,
  visited: Set<string>
): number | undefined {
  if (visited.has(styleId)) {
    return undefined
  }

  visited.add(styleId)
  const style = styles.get(styleId)
  if (!style) {
    return undefined
  }

  if (style.headingLevel) {
    return style.headingLevel
  }

  return style.basedOnId ? resolveInheritedDocxHeadingLevel(style.basedOnId, styles, visited) : undefined
}
