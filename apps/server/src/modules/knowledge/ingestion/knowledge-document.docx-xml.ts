/**
 * 负责：OOXML 的底层读取——解包取 xml、按本地名找元素、取属性值（兼容 w: 前缀）。
 * 不负责：任何业务语义（样式、编号、表格含义都在各自文件里定义）。
 * 被谁调用：knowledge-document.docx-styles / docx-numbering / docx-text / docx-blocks / docx-images。
 */

import { DOMParser } from '@xmldom/xmldom'
import type JSZip from 'jszip'

// ===== 1. 取 xml =====

/** 从 docx 包里读一个 xml 部件；不存在时给 null，由调用方决定是否致命。 */
export async function loadDocxXml(zip: JSZip, entryPath: string): Promise<Document | null> {
  const entry = zip.file(entryPath)
  if (!entry) {
    return null
  }

  const xmlText = await entry.async('text')
  return new DOMParser().parseFromString(xmlText, 'text/xml')
}

// ===== 2. 元素遍历 =====

export function getChildElements(node: Node | null): Element[] {
  if (!node) {
    return []
  }

  const elements: Element[] = []
  for (let index = 0; index < node.childNodes.length; index += 1) {
    const child = node.childNodes[index]
    if (child.nodeType === 1) {
      elements.push(child as Element)
    }
  }

  return elements
}

export function findFirstChildElement(node: Node | null, localName: string): Element | null {
  return getChildElements(node).find((child) => matchesElementName(child, localName)) || null
}

/** 深度优先：把整棵子树里所有同名元素收上来。 */
export function findElementsByName(node: Node | null, localName: string): Element[] {
  if (!node) {
    return []
  }

  const matches: Element[] = []
  for (const child of getChildElements(node)) {
    if (matchesElementName(child, localName)) {
      matches.push(child)
    }
    matches.push(...findElementsByName(child, localName))
  }

  return matches
}

/** 同时认 localName、nodeName 与 `w:` 前缀写法。 */
export function matchesElementName(element: Element, localName: string): boolean {
  return (
    element.localName === localName ||
    element.nodeName === localName ||
    element.nodeName === `w:${localName}`
  )
}

// ===== 3. 取属性 =====

/** 取属性值，同样兼容 `w:` 前缀；取不到给 null（注意区分「空串」和「没有」）。 */
export function getAttributeValue(element: Element | null, attributeName: string): string | null {
  if (!element?.attributes) {
    return null
  }

  for (let index = 0; index < element.attributes.length; index += 1) {
    const attribute = element.attributes.item(index)
    if (!attribute) {
      continue
    }

    if (
      attribute.localName === attributeName ||
      attribute.nodeName === attributeName ||
      attribute.nodeName === `w:${attributeName}`
    ) {
      return attribute.value
    }
  }

  return null
}
