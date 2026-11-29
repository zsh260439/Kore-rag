import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { SMOKE_DOCS } from '../../docs/eval/frozen/smoke/corpus.mjs'

const require = createRequire(import.meta.url)
const JSZip = require('../../.tmp-eval-docs/node_modules/jszip')
const { PDFDocument, PDFName } = require('../../.tmp-eval-docs/node_modules/pdf-lib')

const SRC = 'docs/eval/frozen/smoke/sources'
const errors = []
const archetypes = new Map()

for (const doc of SMOKE_DOCS) {
  const path = join(SRC, doc.file)
  const ext = doc.file.split('.').pop()
  const count = archetypes.get(doc.archetype) || 0
  archetypes.set(doc.archetype, count + 1)

  if (!doc.archetype) errors.push(`${doc.id}: missing archetype`)
  if ((doc.tables || []).length < 2) errors.push(`${doc.id}: needs >=2 tables, got ${(doc.tables || []).length}`)

  if (ext === 'pdf') {
    const pdf = await PDFDocument.load(readFileSync(path))
    const page = pdf.getPage(0)
    const size = page.getSize()
    const xobjects = page.node.Resources()?.lookup(PDFName.of('XObject'))
    const images = xobjects ? xobjects.keys().length : 0
    const scanned = doc.variant === 'scan'
    if (scanned && images === 0) errors.push(`${doc.id}: scan pdf has no image layer`)
    if (!scanned && images > 0) errors.push(`${doc.id}: native pdf should not be a full-page image`)
    if (doc.archetype === 'scan-landscape' && size.width <= size.height) errors.push(`${doc.id}: landscape scan expected`)
    if (doc.archetype !== 'scan-landscape' && size.width > size.height) errors.push(`${doc.id}: unexpected landscape`)
  }

  if (ext === 'docx') {
    const zip = await JSZip.loadAsync(readFileSync(path))
    const xml = await zip.file('word/document.xml').async('string')
    const nested = (xml.match(/<w:tc>[\s\S]*?<w:tbl>/g) || []).length
    const revisions = (xml.match(/<w:ins /g) || []).length + (xml.match(/<w:del /g) || []).length
    if (doc.archetype === 'docx-nested' && nested === 0) errors.push(`${doc.id}: docx-nested without nested table`)
    if (doc.archetype === 'docx-revision' && revisions === 0) errors.push(`${doc.id}: docx-revision without w:ins/w:del`)
  }

  if (ext === 'md') {
    const text = readFileSync(path, 'utf8')
    if ((text.match(/^\|.*\|$/gm) || []).length < 6) errors.push(`${doc.id}: markdown table rows too few`)
    if (doc.archetype === 'md-code' && !text.includes('```')) errors.push(`${doc.id}: md-code without fenced block`)
  }

  if (ext === 'html') {
    const text = readFileSync(path, 'utf8')
    if ((text.match(/<table/g) || []).length < 2) errors.push(`${doc.id}: html needs >=2 tables`)
  }
}

if (archetypes.size < 12) errors.push(`archetypes too few: ${archetypes.size}`)
const multiHead = SMOKE_DOCS.filter((d) => (d.tables || []).some((t) => t.headGroups))
if (multiHead.length < 4) errors.push(`multi-level header docs too few: ${multiHead.length}`)

if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log(`OK variety archetypes=${archetypes.size} multiHead=${multiHead.length} docs=${SMOKE_DOCS.length}`)
