import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
const SMOKE = join(ROOT, 'docs/eval/frozen/smoke')
const FULL = join(ROOT, 'docs/eval/frozen/full')
const FIELDS = ['question', 'ground_truth', 'reference_contexts', 'source_format', 'query_type', 'difficulty', 'source_file']
const FORMATS = {
  smoke: { pdf_native: 11, pdf_scan: 7, docx_standard: 6, docx_complex: 4, md_normal: 5, md_code: 3, txt: 2, html: 2 },
  full: { pdf_native: 135, pdf_scan: 90, docx_standard: 75, docx_complex: 50, md_normal: 60, md_code: 40, txt: 20, html: 20, ppt: 10 }
}
const TYPES = {
  smoke: { single_hop: 16, multi_hop: 10, table_extract: 6, ambiguous: 4, negative: 4 },
  full: { single_hop: 200, multi_hop: 125, table_extract: 75, ambiguous: 50, negative: 50 }
}
const DIFF = { smoke: { easy: 12, medium: 20, hard: 8 }, full: { easy: 150, medium: 250, hard: 100 } }
const errors = []
const norm = (s) => s.replace(/\s+/g, '').replace(/[，。；：！？“”‘’、（）()【】\[\]·—\-_/]/g, '').toLowerCase()

function checkDistribution(name, cases) {
  const count = (key) => cases.reduce((acc, c) => ((acc[c[key]] = (acc[c[key]] || 0) + 1), acc), {})
  const actualFormat = count('source_format')
  const actualType = count('query_type')
  const actualDiff = count('difficulty')
  for (const [key, expected] of Object.entries(FORMATS[name])) {
    if ((actualFormat[key] || 0) !== expected) errors.push(`${name} source_format ${key}: ${actualFormat[key] || 0} != ${expected}`)
  }
  for (const [key, expected] of Object.entries(TYPES[name])) {
    if ((actualType[key] || 0) !== expected) errors.push(`${name} query_type ${key}: ${actualType[key] || 0} != ${expected}`)
  }
  for (const [key, expected] of Object.entries(DIFF[name])) {
    if ((actualDiff[key] || 0) !== expected) errors.push(`${name} difficulty ${key}: ${actualDiff[key] || 0} != ${expected}`)
  }
  if (Object.keys(actualFormat).length !== Object.keys(FORMATS[name]).length) errors.push(`${name} has unexpected source_format`)
  if (Object.keys(actualType).length !== Object.keys(TYPES[name]).length) errors.push(`${name} has unexpected query_type`)
  if (Object.keys(actualDiff).length !== Object.keys(DIFF[name]).length) errors.push(`${name} has unexpected difficulty`)
}

function checkCases(name, cases, sourcesDir) {
  if (new Set(cases.map((c) => c.id)).size !== cases.length) errors.push(`${name}: duplicate ids`)
  for (const c of cases) {
    for (const f of FIELDS) {
      if (!(f in c)) errors.push(`${c.id}: missing ${f}`)
    }
    if (!c.reference_contexts?.length) errors.push(`${c.id}: empty reference_contexts`)
    if (c.query_type === 'negative') {
      if (c.reference_contexts?.length < 1) errors.push(`${c.id}: negative needs distractor context`)
      if (!/无法|没有|未给出|不包含|不能确定|不足以/.test(c.ground_truth)) errors.push(`${c.id}: negative ground_truth lacks refusal`)
      if (c.expected_behavior !== 'refuse') errors.push(`${c.id}: negative missing expected_behavior=refuse`)
    }
    if (c.source_file === '待回填对应源文档名') errors.push(`${c.id}: source_file not filled`)
    if (sourcesDir && !existsSync(join(sourcesDir, c.source_file))) errors.push(`${c.id}: missing source file ${c.source_file}`)
    if (norm(c.question).length < 8) errors.push(`${c.id}: question too short`)
    if (c.question === c.ground_truth) errors.push(`${c.id}: question equals ground_truth`)
  }
  const questions = cases.map((c) => norm(c.question))
  if (new Set(questions).size !== questions.length) errors.push(`${name}: duplicate normalized questions`)
  const docs = cases.map((c) => c.source_file)
  if (new Set(docs).size !== docs.length) errors.push(`${name}: source_file reused across cases`)

  const refusal = cases.filter((c) => c.query_type === 'negative')
  const refusalPath = join(dirname(sourcesDir), 'refusal-slice.json')
  if (refusal.length) {
    if (!existsSync(refusalPath)) errors.push(`${name}: refusal-slice.json missing`)
    else {
      const slice = JSON.parse(readFileSync(refusalPath, 'utf8'))
      const ids = new Set(slice.map((c) => c.id))
      if (ids.size !== refusal.length || refusal.some((c) => !ids.has(c.id))) errors.push(`${name}: refusal slice mismatch`)
      if (slice.some((c) => c.expected_behavior !== 'refuse')) errors.push(`${name}: refusal slice missing expected_behavior`)
    }
  }
}

function overlap(a, b) {
  const set = new Set(a.map((c) => norm(c.question)))
  return b.filter((c) => set.has(norm(c.question))).map((c) => c.id)
}

const smoke = JSON.parse(readFileSync(join(SMOKE, 'smoke.json'), 'utf8'))
checkDistribution('smoke', smoke)
checkCases('smoke', smoke, join(SMOKE, 'sources'))

if (existsSync(join(FULL, 'full.json'))) {
  const full = JSON.parse(readFileSync(join(FULL, 'full.json'), 'utf8'))
  checkDistribution('full', full)
  checkCases('full', full, join(FULL, 'sources'))
  const dup = overlap(smoke, full)
  if (dup.length) errors.push(`cross-set overlap: ${dup.join(',')}`)
  const sharedDocs = new Set(smoke.map((c) => c.source_file))
  const shared = full.filter((c) => sharedDocs.has(c.source_file)).map((c) => c.id)
  if (shared.length) errors.push(`cross-set shared docs: ${shared.join(',')}`)
}

for (const [name, dir] of [['smoke', SMOKE], ['full', FULL]]) {
  const batchDir = join(dir, 'batches')
  if (!existsSync(batchDir)) continue
  const batches = readdirSync(batchDir).filter((f) => f.endsWith('.json'))
  const all = batches.flatMap((f) => JSON.parse(readFileSync(join(batchDir, f), 'utf8')))
  if (all.length && all.length !== (name === 'smoke' ? 40 : 500)) errors.push(`${name}: batch total ${all.length}`)
}

if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log('OK smoke=40 formats=18/10/8/4 types=16/10/6/4/4 difficulty=12/20/8')
