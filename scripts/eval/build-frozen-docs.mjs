import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { SMOKE_DOCS } from '../../docs/eval/frozen/smoke/corpus.mjs'
import { SMOKE_CASES } from '../../docs/eval/frozen/smoke/cases.mjs'
import { renderNative } from './render-native.mjs'
import { renderScan } from './render-scan.mjs'
import { renderDocx } from './render-docx.mjs'
import { renderText } from './render-text.mjs'

const OUT = 'docs/eval/frozen/smoke'
const SRC = join(OUT, 'sources')
const BATCH = join(OUT, 'batches')

rmSync(SRC, { recursive: true, force: true })
mkdirSync(SRC, { recursive: true })
mkdirSync(BATCH, { recursive: true })

for (const doc of SMOKE_DOCS) {
  const ext = doc.file.split('.').pop()
  const path = join(SRC, doc.file)
  if (ext === 'pdf') {
    if (doc.variant === 'scan') await renderScan(doc, path)
    else await renderNative(doc, path)
  } else if (ext === 'docx') await renderDocx(doc, path)
  else renderText(doc, path)
}

const withSource = SMOKE_CASES.map(({ docId, id, ...rest }) => {
  const doc = SMOKE_DOCS.find((d) => d.id === docId)
  return { id, ...rest, source_file: doc.file }
})
writeFileSync(join(OUT, 'smoke.json'), JSON.stringify(withSource, null, 2) + '\n')

const groups = {
  pdf: ['pdf_native', 'pdf_scan'],
  docx: ['docx_standard', 'docx_complex'],
  markdown: ['md_normal', 'md_code'],
  heterogeneous: ['txt', 'html']
}
for (const [name, formats] of Object.entries(groups)) {
  writeFileSync(join(BATCH, `${name}.json`), JSON.stringify(withSource.filter((c) => formats.includes(c.source_format)), null, 2) + '\n')
}
console.log('docs', SMOKE_DOCS.length, 'cases', withSource.length)
