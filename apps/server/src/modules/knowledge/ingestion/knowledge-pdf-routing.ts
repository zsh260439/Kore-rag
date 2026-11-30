/**
 * 负责：PDF 页面检查、解析器路由判定、MinerU 批处理与 VLM 补强等不依赖注入的逻辑。
 * 不负责：配置读取（在 knowledge-pdf-parser.service）。
 * 被谁调用：knowledge-pdf-parser.service。
 */

import { PDFParse } from 'pdf-parse'
import type { ParsedDocument, StructuredBlock } from './knowledge-document.parser.js'
import type { ParseKnowledgeDocumentOptions } from './knowledge-document.parser.js'
import { VLM_ENHANCEMENT_WIDTH } from './knowledge-pdf-parser.types.js'
import type { PdfInspection, PdfRouteDecision } from './knowledge-pdf-parser.types.js'

export function mergeMissingNativePages(
  mineru: ParsedDocument,
  native: ParsedDocument
): ParsedDocument {
  const lastMineruPage = Math.max(0, ...mineru.blocks.map((block) => block.pageNumber ?? 0))
  const missingBlocks = native.blocks.filter((block) => (block.pageNumber ?? 0) > lastMineruPage)
  if (missingBlocks.length === 0) {
    return mineru
  }

  let offset = mineru.rawContent.length + 2
  const rebasedBlocks = missingBlocks.map((block) => {
    const startOffset = offset
    offset += block.content.length + 2
    return { ...block, startOffset, endOffset: startOffset + block.content.length }
  })

  return {
    ...mineru,
    blocks: [...mineru.blocks, ...rebasedBlocks],
    rawContent: [mineru.rawContent, ...rebasedBlocks.map((block) => block.content)].join('\n\n')
  }
}

export async function enhanceRiskyMineruPagesWithVlm(
  buffer: Buffer,
  parsed: ParsedDocument,
  options: ParseKnowledgeDocumentOptions
): Promise<ParsedDocument> {
  if (!options.ocrImage) {
    return parsed
  }

  const riskyPages = resolveVlmEnhancementPages(parsed.blocks)
  if (riskyPages.length === 0) {
    return parsed
  }

  const parser = new PDFParse({ data: buffer })
  const vlmBlocks: StructuredBlock[] = []
  try {
    const screenshots = await parser.getScreenshot({
      partial: riskyPages,
      desiredWidth: VLM_ENHANCEMENT_WIDTH,
      imageBuffer: true,
      imageDataUrl: false
    })

    for (const page of screenshots.pages) {
      const result = await options.ocrImage({
        buffer: Buffer.from(page.data),
        mimeType: 'image/png',
        sourceName: `pdf page ${page.pageNumber} vlm enhancement`
      })
      if (result.status !== 'success' || !result.text?.trim()) {
        continue
      }

      vlmBlocks.push({
        blockType: 'vlm_page',
        content: result.text,
        pageNumber: page.pageNumber,
        sectionPath: [`第 ${page.pageNumber} 页`, 'VLM 结构增强'],
        metadata: {
          vlm: true,
          imageSource: 'pdf_page_screenshot',
          enhancementReason: 'layout_relation_risk',
          width: page.width,
          height: page.height,
          scale: page.scale
        }
      })
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error'
    console.warn(`[KnowledgePDF] VLM page enhancement skipped: ${message}`)
    return parsed
  } finally {
    await parser.destroy()
  }

  return appendStructuredBlocks(parsed, vlmBlocks)
}

export function appendStructuredBlocks(parsed: ParsedDocument, blocks: StructuredBlock[]): ParsedDocument {
  if (blocks.length === 0) {
    return parsed
  }

  const rawParts = parsed.rawContent ? [parsed.rawContent] : []
  let offset = parsed.rawContent.length
  const rebasedBlocks = blocks.map((block) => {
    const content = block.content.trim()
    const startOffset = offset + (rawParts.length > 0 ? 2 : 0)
    offset = startOffset + content.length
    rawParts.push(content)
    return {
      ...block,
      content,
      startOffset,
      endOffset: startOffset + content.length
    }
  })

  return {
    ...parsed,
    blocks: [...parsed.blocks, ...rebasedBlocks],
    rawContent: rawParts.join('\n\n').trim()
  }
}

export function resolveVlmEnhancementPages(blocks: StructuredBlock[]): number[] {
  const pages = new Map<number, StructuredBlock[]>()
  for (const block of blocks) {
    if (typeof block.pageNumber !== 'number') {
      continue
    }

    pages.set(block.pageNumber, [...(pages.get(block.pageNumber) ?? []), block])
  }

  return [...pages.entries()]
    .filter(([, pageBlocks]) => shouldEnhancePdfPageWithVlm(pageBlocks))
    .map(([pageNumber]) => pageNumber)
}

export function shouldEnhancePdfPageWithVlm(blocks: StructuredBlock[]): boolean {
  const lines = blocks
    .flatMap((block) => block.content.split(/\r?\n/))
    .map((line) => line.trim())
    .filter(Boolean)
  const hasVisualBlock = blocks.some((block) =>
    /^(?:image|chart|figure|layout|table)$/i.test(block.blockType) ||
    /visual|dashboard|snapshot|附件|仪表盘|截图|图表/i.test(block.content)
  )
  const hasRelationRisk = hasSeparatedFieldValueRows(lines)

  return hasRelationRisk && (hasVisualBlock || hasCompactFieldValuePage(lines))
}

export function hasSeparatedFieldValueRows(lines: string[]): boolean {
  if (lines.length < 4) {
    return false
  }

  for (let index = 0; index <= lines.length - 4; index += 1) {
    const window = lines.slice(index, index + 8)
    const firstValueIndex = window.findIndex(isValueLikeLine)
    if (firstValueIndex < 2) {
      continue
    }

    const labelCount = window.slice(0, firstValueIndex).filter(isLabelLikeLine).length
    const valueCount = window.slice(firstValueIndex).filter(isValueLikeLine).length
    if (labelCount >= 2 && valueCount >= 2) {
      return true
    }
  }

  return false
}

export function hasCompactFieldValuePage(lines: string[]): boolean {
  const compactLines = lines.filter((line) => line.length <= 36)
  if (compactLines.length < 5) {
    return false
  }

  return compactLines.filter(isLabelLikeLine).length >= 2 &&
    compactLines.filter(isValueLikeLine).length >= 2
}

export function isLabelLikeLine(line: string): boolean {
  const normalized = line.trim()
  if (!normalized || normalized.length > 32 || isValueLikeLine(normalized)) {
    return false
  }

  if (/[。！？??]/.test(normalized)) {
    return false
  }

  return /[\p{Script=Han}A-Za-z]/u.test(normalized)
}

export function isValueLikeLine(line: string): boolean {
  const normalized = line.trim()
  if (!normalized || normalized.length > 40) {
    return false
  }

  return (
    /^\d+(?:\.\d+)?\s*%$/.test(normalized) ||
    /^\d+(?:\.\d+)?\s*(?:hours?|小时|分钟|天|days?)$/i.test(normalized) ||
    /^[A-Z]{2,}(?:-[A-Z0-9]+){1,}\d*$/i.test(normalized) ||
    /^[a-z]+(?:_[a-z0-9]+)+$/i.test(normalized) ||
    /^(?:[<>]=?|≥|≤)\s*\d/.test(normalized) ||
    /^\d+(?:\.\d+)?$/.test(normalized)
  )
}

export async function inspectPdf(buffer: Buffer): Promise<PdfInspection> {
  const parser = new PDFParse({ data: buffer })
  try {
    const result = await parser.getText({ cellSeparator: '\t' })
    const pages = result.pages.map((page) => String(page.text || '').trim())
    const sampledPages = pickInspectionPages(pages.length)
    const images = sampledPages.length > 0
      ? await parser.getImage({
          partial: sampledPages,
          imageThreshold: 240,
          imageBuffer: false,
          imageDataUrl: false
        })
      : null
    const lines = pages.flatMap((page) => page.split('\n').map((line) => line.trim()).filter(Boolean))
    const characters = pages.join('').replace(/\s/g, '')
    const tableLines = lines.filter((line) => line.split('\t').filter(Boolean).length >= 3).length
    const shortLines = lines.filter((line) => line.replace(/\s/g, '').length <= 4).length
    const densePages = pages.filter((page) => page.split('\n').filter(Boolean).length >= 70).length
    const invalidCharacters = [...characters].filter(
      (character) =>
        character === '\uFFFD' ||
        // eslint-disable-next-line no-control-regex -- 此处就是要检测控制字符本身
        /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(character)
    ).length

    return {
      pageCount: pages.length,
      blankPageCount: pages.filter((page) => page.replace(/\s/g, '').length === 0).length,
      invalidCharacterRatio: ratio(invalidCharacters, characters.length),
      imagePageRatio: ratio(
        images?.pages.filter((page) => page.images.length > 0).length ?? 0,
        sampledPages.length
      ),
      tableLineRatio: ratio(tableLines, lines.length),
      shortLineRatio: ratio(shortLines, lines.length),
      densePageRatio: ratio(densePages, pages.length)
    }
  } finally {
    await parser.destroy()
  }
}

export function decidePdfParser(inspection: PdfInspection): PdfRouteDecision {
  const reasons: string[] = []

  if (inspection.pageCount === 0 || inspection.blankPageCount > 0 || inspection.invalidCharacterRatio >= 0.005) {
    if (inspection.pageCount === 0) reasons.push('no_pages')
    if (inspection.blankPageCount > 0) reasons.push('blank_pages')
    if (inspection.invalidCharacterRatio >= 0.005) reasons.push('invalid_characters')
  }

  if (inspection.tableLineRatio >= 0.12) reasons.push('table_layout')
  if (inspection.imagePageRatio >= 0.25) reasons.push('embedded_images')
  if (inspection.shortLineRatio >= 0.35) reasons.push('fragmented_lines')
  if (inspection.densePageRatio >= 0.2) reasons.push('dense_layout')

  // 原生提取只有在没有版面风险信号时才可信；无法确认的文档交给版面解析器。
  return {
    useMineru: reasons.length > 0,
    reasons: reasons.length > 0 ? reasons : ['clean_selectable_text']
  }
}

export function ratio(value: number, total: number): number {
  return total > 0 ? value / total : 0
}

export function pickInspectionPages(pageCount: number): number[] {
  if (pageCount <= 8) {
    return Array.from({ length: pageCount }, (_, index) => index + 1)
  }

  return [...new Set([1, 2, 3, Math.ceil(pageCount / 2), pageCount - 2, pageCount - 1, pageCount])]
}

export function withParser(
  document: ParsedDocument,
  engine: NonNullable<ParsedDocument['parser']>['engine'],
  reasons: string[]
): ParsedDocument {
  return { ...document, parser: { engine, reasons } }
}

export function getMineruErrorMessage(error: unknown): string {
  const detail = error instanceof Error ? error.message : 'unknown error'
  return `MinerU PDF 解析失败：${detail}`
}

export function wait(milliseconds: number): Promise<void> {
  return new Promise((resolveWait) => setTimeout(resolveWait, milliseconds))
}

export async function downloadMineruArchive(url: string, timeoutMs: number): Promise<Uint8Array> {
  const response = await fetchMineruResource('archive download', url, {
    headers: { 'Accept': 'application/zip' },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!response.ok) {
    throw new Error(`MinerU archive download returned HTTP ${response.status}`)
  }
  return new Uint8Array(await response.arrayBuffer())
}

export async function fetchMineruResource(
  stage: string,
  url: string,
  init: RequestInit
): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'unknown error'
    const cause = error instanceof Error && error.cause && typeof error.cause === 'object'
      ? (error.cause as { code?: string }).code
      : undefined
    throw new Error(`MinerU ${stage} failed: ${detail}${cause ? ` (${cause})` : ''}`, { cause: error })
  }
}


