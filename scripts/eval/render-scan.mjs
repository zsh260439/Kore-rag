import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const { PDFDocument } = require('../../.tmp-eval-docs/node_modules/pdf-lib')
const { createCanvas, GlobalFonts } = require('../../.tmp-eval-docs/node_modules/@napi-rs/canvas')

const FONT_PATH = 'C:/Windows/Fonts/simhei.ttf'
GlobalFonts.registerFromPath(FONT_PATH, 'SimHei')

const clean = (text) => String(text).replace(/\s+/g, ' ').trim()

function wrap(value, widthPx, fontPx) {
  const limit = Math.max(1, Math.floor(widthPx / (fontPx * 1.02)))
  const lines = []
  let line = ''
  for (const ch of clean(value)) {
    if (line.length >= limit) {
      lines.push(line)
      line = ''
    }
    line += ch
  }
  if (line) lines.push(line)
  return lines
}

function paper(ctx, W, H) {
  ctx.fillStyle = '#dcd8ce'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#f9f6ee'
  ctx.fillRect(W * 0.012, H * 0.012, W * 0.976, H * 0.976)
  ctx.strokeStyle = 'rgba(120,115,105,0.18)'
  ctx.lineWidth = 1
  for (let i = 0; i < 26; i++) {
    ctx.beginPath()
    ctx.moveTo(0, (H / 26) * i + Math.random() * 2)
    ctx.lineTo(W, (H / 26) * i + Math.random() * 2)
    ctx.stroke()
  }
}

function noise(ctx, W, H, amount) {
  ctx.globalAlpha = amount
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = i % 4 ? '#000' : '#fff'
    ctx.fillRect(Math.random() * W, Math.random() * H, 1.2, 1.2)
  }
  ctx.globalAlpha = 1
}

function addWatermark(ctx, W, H, label) {
  ctx.save()
  ctx.translate(W / 2, H / 2)
  ctx.rotate(-Math.PI / 6)
  ctx.font = `bold ${Math.round(W * 0.09)}px SimHei`
  ctx.fillStyle = 'rgba(150,30,30,0.10)'
  ctx.textAlign = 'center'
  ctx.fillText(label, 0, 0)
  ctx.restore()
  ctx.textAlign = 'left'
}

function addStamp(ctx, W, H, label) {
  const size = Math.round(W * 0.13)
  const x = W - size - W * 0.07
  const y = H - size - H * 0.10
  ctx.save()
  ctx.strokeStyle = 'rgba(160,25,25,0.55)'
  ctx.lineWidth = Math.max(2, W * 0.0022)
  ctx.beginPath()
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = 'rgba(160,25,25,0.62)'
  ctx.font = `${Math.round(size * 0.2)}px SimHei`
  ctx.textAlign = 'center'
  ctx.fillText(label, x + size / 2, y + size * 0.52)
  ctx.font = `${Math.round(size * 0.13)}px SimHei`
  ctx.fillText('2026-11-29', x + size / 2, y + size * 0.72)
  ctx.restore()
  ctx.textAlign = 'left'
}

function addAnnotations(ctx, W, H, notes, scale) {
  notes.forEach((note, index) => {
    const x = W * 0.80
    const y = H * 0.28 + index * H * 0.14
    ctx.save()
    ctx.font = `italic ${Math.round(15 * scale)}px KaiTi`
    ctx.fillStyle = 'rgba(20,60,150,0.72)'
    ctx.rotate(-0.04 + index * 0.02)
    ctx.fillText(note, x, y)
    ctx.strokeStyle = 'rgba(20,60,150,0.45)'
    ctx.beginPath()
    ctx.moveTo(x - 16, y + 4)
    ctx.lineTo(x + Math.min(140, W - x - 20), y - 2)
    ctx.stroke()
    ctx.restore()
  })
}

function drawTableBlock(ctx, spec, x, y, width, scale, fontSize) {
  const cols = spec.head.length
  const cellW = width / cols
  const lineH = fontSize * 1.45
  let cy = y
  const drawRow = (cells, bold) => {
    const lines = Math.max(...cells.map((c) => wrap(c, cellW - 8, fontSize).length))
    const h = lines * lineH + 8
    ctx.strokeStyle = 'rgba(70,70,70,0.65)'
    ctx.lineWidth = 1.1 * scale
    ctx.strokeRect(x, cy, width, h)
    for (let i = 1; i < cols; i++) {
      ctx.beginPath()
      ctx.moveTo(x + i * cellW, cy)
      ctx.lineTo(x + i * cellW, cy + h)
      ctx.stroke()
    }
    if (bold) {
      ctx.fillStyle = 'rgba(210,215,210,0.55)'
      ctx.fillRect(x, cy, width, h)
    }
    cells.forEach((cell, i) => {
      ctx.fillStyle = '#232323'
      ctx.font = `${bold ? 'bold ' : ''}${fontSize}px SimHei`
      let ty = cy + fontSize + 2
      for (const line of wrap(cell, cellW - 8, fontSize)) {
        ctx.fillText(line, x + i * cellW + 4, ty)
        ty += lineH
      }
    })
    cy += h
  }
  if (spec.caption) {
    ctx.fillStyle = '#4a4a4a'
    ctx.font = `${fontSize}px SimHei`
    ctx.fillText(clean(spec.caption), x, cy)
    cy += fontSize * 1.8
  }
  drawRow(spec.head, true)
  for (const row of spec.rows) drawRow(row, false)
  return cy
}

async function build(doc, path, { landscape = false, scale = 2.0, jpeg = 82, low = false, double = false, form = false }) {
  const W = Math.round((landscape ? 842 : 595) * scale)
  const H = Math.round((landscape ? 595 : 842) * scale)
  const canvases = []

  const bodyPage = () => {
    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')
    paper(ctx, W, H)
    const margin = W * 0.075
    let y = H * 0.10
    ctx.fillStyle = '#1d2a2e'
    ctx.font = `bold ${Math.round((landscape ? 26 : 30) * scale * 0.5)}px SimHei`
    for (const line of wrap(doc.title, W - margin * 2, 30 * scale * 0.5)) {
      ctx.fillText(line, margin, y)
      y += 30 * scale * 0.5 * 1.35
    }
    ctx.fillStyle = '#555'
    ctx.font = `${Math.round(15 * scale * 0.55)}px SimHei`
    ctx.fillText(doc.org, margin, y)
    y += 26 * scale * 0.55
    const fontSize = Math.round((low ? 15 : 16) * scale * 0.55)
    const lineH = fontSize * 1.62
    const drawText = (value, x, width, color = '#262626') => {
      ctx.fillStyle = color
      ctx.font = `${fontSize}px SimHei`
      for (const line of wrap(value, width, fontSize)) {
        ctx.fillText(line, x, y)
        y += lineH
      }
    }
    if (landscape) {
      const gap = W * 0.03
      const colW = (W - margin * 2 - gap) / 2
      const top = y
      let ly = top
      const leftX = margin
      for (const [title, body] of doc.sections) {
        ctx.fillStyle = '#1f4a50'
        ctx.font = `bold ${fontSize + 2}px SimHei`
        ctx.fillText(clean(title), leftX, ly)
        ly += lineH * 1.1
        ctx.fillStyle = '#262626'
        ctx.font = `${fontSize}px SimHei`
        for (const line of wrap(body, colW, fontSize)) {
          ctx.fillText(line, leftX, ly)
          ly += lineH
        }
        ly += 6
      }
      let ry = top
      const rightX = margin + colW + gap
      for (const spec of doc.tables || []) {
        ry = drawTableBlock(ctx, spec, rightX, ry, colW, scale, Math.round(11 * scale * 0.55))
        ry += 8
      }
    } else if (double) {
      const gap = W * 0.035
      const colW = (W - margin * 2 - gap) / 2
      const splitAt = Math.ceil(doc.sections.length / 2)
      const columns = [doc.sections.slice(0, splitAt), doc.sections.slice(splitAt)]
      const top = y
      columns.forEach((sections, index) => {
        y = top
        const x = margin + index * (colW + gap)
        for (const [title, body] of sections) {
          ctx.fillStyle = '#1f4a50'
          ctx.font = `bold ${fontSize + 2}px SimHei`
          ctx.fillText(clean(title), x, y)
          y += lineH * 1.1
          drawText(body, x, colW)
          y += 4
        }
      })
    } else {
      for (const [title, body] of doc.sections) {
        ctx.fillStyle = '#1f4a50'
        ctx.font = `bold ${fontSize + 2}px SimHei`
        ctx.fillText(clean(title), margin, y)
        y += lineH * 1.1
        drawText(body, margin, W - margin * 2)
        y += 6
      }
    }
    if (form) {
      y += 10
      const fields = [['办理人', ''], ['联系电话', ''], ['办理日期', ''], ['经办人', '']]
      ctx.strokeStyle = 'rgba(60,60,60,0.7)'
      fields.forEach(([label], index) => {
        const col = index % 2
        const row = Math.floor(index / 2)
        const bw = (W - margin * 2) / 2
        const bh = 34 * scale * 0.6
        const bx = margin + col * bw
        const by = y + row * bh
        ctx.strokeRect(bx, by, bw, bh)
        ctx.fillStyle = '#333'
        ctx.font = `${fontSize}px SimHei`
        ctx.fillText(label, bx + 6, by + bh * 0.62)
      })
      y += 34 * scale * 0.6 * 2 + 10
    }
    if (doc.watermark) addWatermark(ctx, W, H, doc.watermark)
    if (doc.annotations) addAnnotations(ctx, W, H, doc.annotations, scale)
    addStamp(ctx, W, H, doc.annotations ? '已复核' : '受控')
    noise(ctx, W, H, low ? 0.16 : 0.05)
    return canvas
  }

  canvases.push(bodyPage())

  if (doc.tables?.length && !landscape) {
    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')
    paper(ctx, W, H)
    const margin = W * 0.06
    let y = H * 0.08
    for (const spec of doc.tables) {
      const needed = (spec.rows.length + 2) * 24 * scale * 0.6 + 30
      if (y + needed > H * 0.92) {
        canvases.push(canvas)
        const next = createCanvas(W, H)
        paper(next.getContext('2d'), W, H)
        y = H * 0.08
        const nextCtx = next.getContext('2d')
        y = drawTableBlock(nextCtx, spec, margin, y, W - margin * 2, scale, Math.round(13 * scale * 0.55))
        if (doc.watermark) addWatermark(nextCtx, W, H, doc.watermark)
        noise(nextCtx, W, H, low ? 0.16 : 0.05)
        canvases.push(next)
        continue
      }
      y = drawTableBlock(ctx, spec, margin, y, W - margin * 2, scale, Math.round(13 * scale * 0.55))
      y += 10
    }
    if (doc.watermark) addWatermark(ctx, W, H, doc.watermark)
    noise(ctx, W, H, low ? 0.16 : 0.05)
    canvases.push(canvas)
  }

  const pdf = await PDFDocument.create()
  for (const canvas of canvases) {
    const page = pdf.addPage([landscape ? 842 : 595, landscape ? 595 : 842])
    const img = await pdf.embedJpg(canvas.toBuffer('image/jpeg', jpeg))
    page.drawImage(img, { x: 0, y: 0, width: landscape ? 842 : 595, height: landscape ? 595 : 842 })
  }
  writeFileSync(path, await pdf.save())
}

export async function renderScan(doc, path) {
  const map = {
    'scan-twocol': { double: true, scale: 2.2 },
    'scan-form': { form: true, scale: 2.1 },
    'scan-lowres': { low: true, scale: 1.12, jpeg: 52 },
    'scan-landscape': { landscape: true, scale: 2.0 }
  }
  const opts = map[doc.archetype]
  if (!opts) throw new Error(`unknown scan archetype ${doc.archetype} for ${doc.id}`)
  await build(doc, path, opts)
}
