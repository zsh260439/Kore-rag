import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const JSZip = require('../../.tmp-eval-docs/node_modules/jszip')
const pdfjs = await import(pathToFileURL(resolve('.tmp-eval-docs/node_modules/pdfjs-dist/legacy/build/pdf.mjs')).href)

const SRC = 'docs/eval/frozen/smoke/sources'
const cases = JSON.parse(readFileSync('docs/eval/frozen/smoke/smoke.json', 'utf8'))
const norm = (value) => value.replace(/\s+/g, '').replace(/[，。；：！？“”‘’、（）()【】\[\]·—\-_/|]/g, '')

async function textOf(file) {
  const ext = file.split('.').pop()
  const path = join(SRC, file)
  if (ext === 'pdf') {
    const data = new Uint8Array(readFileSync(path))
    const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise
    let text = ''
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      text += content.items.map((item) => item.str).join('')
    }
    return text
  }
  if (ext === 'docx') {
    const zip = await JSZip.loadAsync(readFileSync(path))
    const xml = await zip.file('word/document.xml').async('string')
    return xml.replace(/<[^>]+>/g, '')
  }
  return readFileSync(path, 'utf8').replace(/<[^>]+>/g, '')
}

const errors = []
const scanned = []
for (const testCase of cases) {
  if (testCase.source_format === 'pdf_scan') {
    scanned.push(testCase.id)
    continue
  }
  const text = norm(await textOf(testCase.source_file))
  for (const context of testCase.reference_contexts) {
    if (!text.includes(norm(context))) errors.push(`${testCase.id}: context not found in ${testCase.source_file}: ${context.slice(0, 40)}`)
  }
}

if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log(`OK contexts verified for ${cases.length - scanned.length} text-layer cases; ${scanned.length} scan cases require OCR`)
