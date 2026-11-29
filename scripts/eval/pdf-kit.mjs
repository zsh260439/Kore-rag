import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const { PDFDocument, rgb, degrees } = require('../../.tmp-eval-docs/node_modules/pdf-lib')
const fontkit = require('../../.tmp-eval-docs/node_modules/@pdf-lib/fontkit')

export const FONT_PATH = 'C:/Windows/Fonts/simhei.ttf'
export { rgb, degrees }

export async function createPdfKit({ size = 'A4', margin = 52, header = '', footer = '', pageNumber = true, accent = rgb(0.09, 0.36, 0.4), rule = rgb(0.2, 0.42, 0.46) } = {}) {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const font = await pdf.embedFont(readFileSync(FONT_PATH), { subset: true })
  const dims = size === 'A4-landscape' ? [842, 595] : [595, 842]
  const state = {
    pdf,
    font,
    pageW: dims[0],
    pageH: dims[1],
    margin,
    header,
    footer,
    pageNumber,
    accent,
    rule,
    page: null,
    y: 0,
    pageIndex: 0
  }
  newPage(state)
  return state
}

export function newPage(state) {
  state.page = state.pdf.addPage([state.pageW, state.pageH])
  state.pageIndex += 1
  state.y = state.pageH - state.margin
  const { page, pageW, pageH, margin, font } = state
  if (state.header) {
    page.drawText(state.header, { x: margin, y: pageH - margin + 18, size: 7.5, font, color: rgb(0.45, 0.45, 0.45) })
    page.drawLine({ start: { x: margin, y: pageH - margin + 10 }, end: { x: pageW - margin, y: pageH - margin + 10 }, thickness: 0.5, color: rgb(0.75, 0.75, 0.75) })
  }
  if (state.footer) {
    page.drawText(state.footer, { x: margin, y: margin - 22, size: 7, font, color: rgb(0.5, 0.5, 0.5) })
  }
  if (state.pageNumber) {
    const label = `第 ${state.pageIndex} 页`
    const width = font.widthOfTextAtSize(label, 7.5)
    page.drawText(label, { x: pageW - margin - width, y: margin - 22, size: 7.5, font, color: rgb(0.45, 0.45, 0.45) })
  }
}

export function ensure(state, height) {
  if (state.y - height < state.margin + 10) newPage(state)
}

export function charsPerLine(width, size) {
  return Math.max(1, Math.floor(width / (size * 1.02)))
}

export function wrapText(text, width, size) {
  const limit = charsPerLine(width, size)
  const lines = []
  let line = ''
  for (const ch of String(text).replace(/\s+/g, ' ').trim()) {
    if (line.length >= limit) {
      lines.push(line)
      line = ''
    }
    line += ch
  }
  if (line) lines.push(line)
  return lines
}

export function text(state, value, { size = 10, x = state.margin, width = state.pageW - state.margin * 2, color = rgb(0.15, 0.15, 0.15), leading = 1.55, after = 2 } = {}) {
  for (const line of wrapText(value, width, size)) {
    ensure(state, size * leading)
    state.page.drawText(line, { x, y: state.y, size, font: state.font, color })
    state.y -= size * leading
  }
  state.y -= after
}

export function heading(state, value, { size = 13, color = rgb(0.06, 0.24, 0.28), rule = false } = {}) {
  ensure(state, size * 2.2)
  state.y -= 4
  state.page.drawText(value, { x: state.margin, y: state.y, size, font: state.font, color })
  state.y -= size * 1.35
  if (rule) {
    state.page.drawLine({ start: { x: state.margin, y: state.y + 3 }, end: { x: state.pageW - state.margin, y: state.y + 3 }, thickness: 0.8, color: state.rule })
    state.y -= 5
  }
}

function cellText(cell) {
  return String(cell).replace(/\s+/g, ' ').trim()
}

/**
 * 支持多级表头（headGroups）与跨页续表。headGroups 比 head 长时，按相邻同名合并。
 */
export function table(state, spec, { fontSize = 8, colWeights = null, border = 0.5, headerFill = rgb(0.9, 0.94, 0.94), captionSize = 8.5, zebra = false } = {}) {
  const { head, rows, caption, headGroups, colWeights: specWeights } = spec
  const cols = head.length
  const usable = state.pageW - state.margin * 2
  const weights = colWeights || specWeights || head.map(() => 1)
  const sum = weights.reduce((a, b) => a + b, 0)
  const widths = weights.map((w) => (usable * w) / sum)

  const rowHeight = (cells) => {
    let lines = 1
    cells.forEach((cell, i) => {
      lines = Math.max(lines, wrapText(cellText(cell), widths[i] - 6, fontSize).length)
    })
    return lines * fontSize * 1.4 + 6
  }

  const drawRow = (cells, { bold = false, fill = null, height = null } = {}) => {
    const h = height || rowHeight(cells)
    ensure(state, h + 4)
    const top = state.y
    if (fill) state.page.drawRectangle({ x: state.margin, y: top - h, width: usable, height: h, color: fill })
    let x = state.margin
    cells.forEach((cell, i) => {
      state.page.drawRectangle({ x, y: top - h, width: widths[i], height: h, borderColor: rgb(0.35, 0.35, 0.35), borderWidth: border })
      let ty = top - fontSize - 3
      for (const line of wrapText(cellText(cell), widths[i] - 6, fontSize)) {
        state.page.drawText(line, { x: x + 3, y: ty, size: fontSize, font: state.font, color: rgb(0.12, 0.12, 0.12) })
        ty -= fontSize * 1.4
      }
      x += widths[i]
    })
    state.y = top - h
  }

  if (caption) {
    ensure(state, captionSize * 2)
    state.y -= captionSize * 0.4
    state.page.drawText(caption, { x: state.margin, y: state.y - captionSize, size: captionSize, font: state.font, color: rgb(0.3, 0.3, 0.3) })
    state.y -= captionSize * 1.9
  }

  if (headGroups) {
    const groups = []
    headGroups.forEach((g, i) => {
      const last = groups[groups.length - 1]
      if (last && last.label === g) last.span += 1
      else groups.push({ label: g, span: 1, start: i })
    })
    const h = rowHeight(head)
    ensure(state, h * 2 + 4)
    const top = state.y
    state.page.drawRectangle({ x: state.margin, y: top - h, width: usable, height: h, color: headerFill })
    let x = state.margin
    for (const group of groups) {
      const w = widths.slice(group.start, group.start + group.span).reduce((a, b) => a + b, 0)
      state.page.drawRectangle({ x, y: top - h, width: w, height: h, borderColor: rgb(0.35, 0.35, 0.35), borderWidth: border })
      const label = group.label
      const tw = state.font.widthOfTextAtSize(label, fontSize)
      state.page.drawText(label, { x: x + Math.max(2, (w - tw) / 2), y: top - fontSize - 3, size: fontSize, font: state.font, color: rgb(0.1, 0.1, 0.1) })
      x += w
    }
    state.y = top - h
    drawRow(head, { bold: true, fill: headerFill })
  } else {
    drawRow(head, { bold: true, fill: headerFill })
  }

  rows.forEach((row, index) => {
    if (state.y - rowHeight(row) < state.margin + 10) {
      newPage(state)
      text(state, `${caption ? caption + '（续）' : '（续）'}`, { size: captionSize, color: rgb(0.3, 0.3, 0.3), after: 1 })
      if (headGroups) {
        const h = rowHeight(head)
        drawRow(head, { bold: true, fill: headerFill, height: h })
      } else {
        drawRow(head, { bold: true, fill: headerFill })
      }
    }
    drawRow(row, { fill: zebra && index % 2 === 1 ? rgb(0.965, 0.972, 0.97) : null })
  })
  state.y -= 14
}

export function watermark(state, label, { opacity = 0.12, angle = 32, size = 46 } = {}) {
  for (const page of state.pdf.getPages()) {
    page.drawText(label, {
      x: state.pageW * 0.12,
      y: state.pageH * 0.3,
      size,
      font: state.font,
      color: rgb(0.6, 0.1, 0.1),
      opacity,
      rotate: degrees(angle)
    })
  }
}

export function stamp(state, label, { x = null, y = null } = {}) {
  const page = state.page
  const w = 120
  const h = 46
  const px = x ?? state.pageW - state.margin - w
  const py = y ?? state.margin + 80
  page.drawRectangle({ x: px, y: py, width: w, height: h, borderColor: rgb(0.7, 0.1, 0.1), borderWidth: 1.6, opacity: 0.85 })
  page.drawText(label, { x: px + 12, y: py + 26, size: 11, font: state.font, color: rgb(0.7, 0.1, 0.1), opacity: 0.85 })
  page.drawText('2026-11-29', { x: px + 12, y: py + 10, size: 8, font: state.font, color: rgb(0.7, 0.1, 0.1), opacity: 0.85 })
}

export function callout(state, title, body, { fill = rgb(0.96, 0.94, 0.86), accent = rgb(0.55, 0.42, 0.1) } = {}) {
  const width = state.pageW - state.margin * 2
  const lines = wrapText(body, width - 18, 8.5)
  const h = 18 + lines.length * 12
  ensure(state, h + 6)
  const top = state.y
  state.page.drawRectangle({ x: state.margin, y: top - h, width, height: h, color: fill })
  state.page.drawRectangle({ x: state.margin, y: top - h, width: 3, height: h, color: accent })
  state.page.drawText(title, { x: state.margin + 10, y: top - 13, size: 8.5, font: state.font, color: accent })
  let ty = top - 25
  for (const line of lines) {
    state.page.drawText(line, { x: state.margin + 10, y: ty, size: 8.5, font: state.font, color: rgb(0.25, 0.25, 0.25) })
    ty -= 12
  }
  state.y = top - h - 8
}

export function footerNote(state, value) {
  text(state, value, { size: 7.5, color: rgb(0.45, 0.45, 0.45) })
}

export function footnotes(state, notes = []) {
  if (!notes.length) return
  ensure(state, 16)
  state.page.drawLine({ start: { x: state.margin, y: state.y + 6 }, end: { x: state.margin + 90, y: state.y + 6 }, thickness: 0.6, color: rgb(0.6, 0.6, 0.6) })
  state.y -= 6
  for (const note of notes) text(state, note, { size: 7.2, color: rgb(0.4, 0.4, 0.4), leading: 1.5, after: 0 })
}

export async function save(state, path) {
  const { writeFileSync } = await import('node:fs')
  writeFileSync(path, await state.pdf.save())
}
