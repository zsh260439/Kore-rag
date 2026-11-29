import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Pool, PoolClient } from 'pg'
import { nextVersionLabel, stableId } from './eval-ids.js'
import type { Row } from './eval-mappers.js'
import { withTransaction } from './eval-repo.js'

export type FrozenSplit = 'smoke' | 'full'

interface FrozenCase {
  id: string
  question: string
  groundTruth: string
  referenceContexts: string[]
  sourceFormat: string
  sourceFile: string
  sourceDocId: string
  queryType: string
  difficulty: string
  expectedBehavior: 'answer' | 'refuse'
}

interface DatasetSpec {
  split: FrozenSplit
  relativePath: string
  name: string
}

interface PreparedDataset {
  spec: DatasetSpec
  source: string
  raw: string
  cases: FrozenCase[]
  goldFactCount: number
}

export interface FrozenSeedResult {
  split: FrozenSplit
  id: string
  label: string
  caseCount: number
  created: boolean
}

const SPECS: DatasetSpec[] = [
  { split: 'smoke', relativePath: 'smoke/smoke.json', name: '冻结冒烟集' },
  { split: 'full', relativePath: 'full/full.json', name: '冻结全量集' }
]

/** UI 只有三型；ambiguous 需要跨片段对照，和 multi_hop 一样落到 multi。 */
const KIND_BY_QUERY_TYPE: Record<string, 'fact' | 'multi' | 'refusal'> = {
  single_hop: 'fact',
  table_extract: 'fact',
  multi_hop: 'multi',
  ambiguous: 'multi',
  negative: 'refusal'
}

/**
 * 把 docs/eval/frozen 的冻结集导入 eval 表。
 * - dataset 以 source 路径为幂等键，重复导入保持原 label；
 * - case 以 (dataset, case_key) UPSERT，稳定 id 保留已有 case_runs；
 * - 只删除冻结文件中已不存在的旧 case；
 * - 全部文件先解析，再在一个事务内落库，避免半套数据。
 */
export async function seedFrozenData(
  pool: Pool,
  schema: string,
  dir: string,
  options: { currentSplit?: FrozenSplit } = {}
): Promise<FrozenSeedResult[]> {
  const prepared: PreparedDataset[] = []
  for (const spec of SPECS) {
    const source = `docs/eval/frozen/${spec.relativePath}`
    const raw = await readOptional(join(dir, spec.relativePath))
    if (raw === null) continue
    prepared.push({
      spec,
      source,
      raw,
      cases: parseCases(raw, source),
      goldFactCount: spec.split === 'full' ? await corpusFactCount(dir) : 0
    })
  }
  if (prepared.length === 0) {
    throw new Error(
      `未找到冻结评测集：${join(dir, 'smoke/smoke.json')}；` +
      '先运行 scripts/eval/build-frozen-docs.mjs 生成'
    )
  }
  if (
    options.currentSplit !== undefined &&
    !prepared.some((item) => item.spec.split === options.currentSplit)
  ) {
    throw new Error(`当前集 ${options.currentSplit} 未导入`)
  }

  return withTransaction(pool, async (client) => {
    const results: FrozenSeedResult[] = []
    for (const item of prepared) results.push(await importDataset(client, schema, item))
    if (options.currentSplit !== undefined) {
      const target = results.find((item) => item.split === options.currentSplit)!
      await client.query(
        `UPDATE ${schema}.eval_dataset_versions SET is_current = false WHERE is_current`
      )
      await client.query(
        `UPDATE ${schema}.eval_dataset_versions SET is_current = true WHERE id = $1`,
        [target.id]
      )
    }
    return results
  })
}

async function importDataset(
  client: PoolClient,
  schema: string,
  prepared: PreparedDataset
): Promise<FrozenSeedResult> {
  const { spec, source, raw, cases, goldFactCount } = prepared
  const table = `${schema}.eval_dataset_versions`
  const existing = await client.query(
    `SELECT id, label, meta FROM ${table} WHERE source = $1`,
    [source]
  )
  const existingRow = existing.rows[0] as Row | undefined
  const created = existingRow === undefined
  const id = created ? stableId('frozen-ds', spec.split) : String(existingRow!.id)
  const label = created ? await nextVersionLabel(client, table) : String(existingRow!.label)
  const counts = {
    fact: cases.filter((item) => KIND_BY_QUERY_TYPE[item.queryType] === 'fact').length,
    multi: cases.filter((item) => KIND_BY_QUERY_TYPE[item.queryType] === 'multi').length,
    refusal: cases.filter((item) => KIND_BY_QUERY_TYPE[item.queryType] === 'refusal').length
  }
  const sourceSha256 = createHash('sha256').update(raw).digest('hex')
  const previousSha = (existingRow?.meta as { sourceSha256?: string } | null)?.sourceSha256
  const shaChanged = previousSha !== undefined && previousSha !== sourceSha256
  const meta = {
    sourceSha256,
    importedAt: new Date().toISOString(),
    goldFactCount,
    distributions: {
      queryType: countBy(cases.map((item) => item.queryType)),
      sourceFormat: countBy(cases.map((item) => item.sourceFormat)),
      difficulty: countBy(cases.map((item) => item.difficulty)),
      expectedBehavior: countBy(cases.map((item) => item.expectedBehavior))
    }
  }

  if (created) {
    await client.query(
      `INSERT INTO ${table}
         (id, label, name, case_count, fact_count, multi_count, refusal_count,
          source, gold_fact_count, judge_method, split, meta, is_current)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'ground_truth + reference_contexts + refusal',$10,$11::jsonb,false)`,
      [id, label, spec.name, cases.length, counts.fact, counts.multi, counts.refusal,
        source, goldFactCount, spec.split, JSON.stringify(meta)]
    )
  } else {
    if (shaChanged) {
      await client.query(
        `DELETE FROM ${schema}.eval_case_runs
          WHERE case_id IN (SELECT id FROM ${schema}.eval_cases WHERE dataset_version_id = $1)`,
        [id]
      )
    }
    await client.query(
      `UPDATE ${table}
          SET name = $2, case_count = $3, fact_count = $4, multi_count = $5,
              refusal_count = $6, gold_fact_count = $7, split = $8, meta = $9::jsonb
        WHERE id = $1`,
      [id, spec.name, cases.length, counts.fact, counts.multi, counts.refusal,
        goldFactCount, spec.split, JSON.stringify(meta)]
    )
  }

  for (const [index, item] of cases.entries()) {
    const evidence = item.referenceContexts.map((snippet) => ({
      document: item.sourceFile,
      snippet,
      score: null
    }))
    await client.query(
      `INSERT INTO ${schema}.eval_cases
         (id, dataset_version_id, case_key, question, kind, answer, score, passed, why,
          spans, evidence, query_type, difficulty, source_format, source_doc_id,
          source_file, reference_contexts, expected_behavior, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,NULL,NULL,'','[]'::jsonb,$7::jsonb,$8,$9,$10,$11,$12,$13::jsonb,$14,$15)
       ON CONFLICT (dataset_version_id, case_key) DO UPDATE SET
         question = EXCLUDED.question,
         kind = EXCLUDED.kind,
         answer = EXCLUDED.answer,
         evidence = EXCLUDED.evidence,
         query_type = EXCLUDED.query_type,
         difficulty = EXCLUDED.difficulty,
         source_format = EXCLUDED.source_format,
         source_doc_id = EXCLUDED.source_doc_id,
         source_file = EXCLUDED.source_file,
         reference_contexts = EXCLUDED.reference_contexts,
         expected_behavior = EXCLUDED.expected_behavior,
         sort_order = EXCLUDED.sort_order`,
      [stableId('frozen-case', `${spec.split}:${item.id}`), id, item.id, item.question,
        KIND_BY_QUERY_TYPE[item.queryType], item.groundTruth, JSON.stringify(evidence),
        item.queryType, item.difficulty, item.sourceFormat, item.sourceDocId,
        item.sourceFile, JSON.stringify(item.referenceContexts), item.expectedBehavior, index]
    )
  }
  await client.query(
    `DELETE FROM ${schema}.eval_cases
      WHERE dataset_version_id = $1 AND case_key <> ALL($2::text[])`,
    [id, cases.map((item) => item.id)]
  )
  if (shaChanged) {
    await client.query(
      `UPDATE ${schema}.eval_cases SET score = NULL, passed = NULL, why = ''
        WHERE dataset_version_id = $1`,
      [id]
    )
  }
  return { split: spec.split, id, label, caseCount: cases.length, created }
}

function parseCases(raw: string, source: string): FrozenCase[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(`${source} 不是合法 JSON`)
  }
  if (!Array.isArray(parsed)) throw new Error(`${source} 顶层必须是数组`)
  if (parsed.length === 0) throw new Error(`${source} 不能为空`)
  return parsed.map((item, index) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`${source} 第 ${index + 1} 条必须是对象`)
    }
    const row = item as Record<string, unknown>
    const id = text(row, 'id', index, source)
    const queryType = text(row, 'query_type', index, source)
    if (KIND_BY_QUERY_TYPE[queryType] === undefined) {
      throw new Error(`${source} 第 ${index + 1} 条 query_type 未知：${queryType}`)
    }
    const expected = row.expected_behavior
    if (expected !== undefined && expected !== 'answer' && expected !== 'refuse') {
      throw new Error(`${source} 第 ${index + 1} 条 expected_behavior 非法`)
    }
    if (queryType === 'negative' && expected === 'answer') {
      throw new Error(`${source} 第 ${index + 1} 条 negative 用例不能标 answer`)
    }
    const contexts = row.reference_contexts
    if (!Array.isArray(contexts) || contexts.some((value) => typeof value !== 'string' || value === '')) {
      throw new Error(`${source} 第 ${index + 1} 条 reference_contexts 非法`)
    }
    const sourceFile = text(row, 'source_file', index, source)
    const sourceDocId = /^[A-Z]\d{2,3}/.exec(sourceFile)?.[0]
    if (sourceDocId === undefined) {
      throw new Error(`${source} 第 ${index + 1} 条 source_file 缺少文档编号：${sourceFile}`)
    }
    return {
      id,
      question: text(row, 'question', index, source),
      groundTruth: text(row, 'ground_truth', index, source),
      referenceContexts: contexts,
      sourceFormat: text(row, 'source_format', index, source),
      sourceFile,
      sourceDocId,
      queryType,
      difficulty: text(row, 'difficulty', index, source),
      expectedBehavior: expected === 'refuse' || queryType === 'negative' ? 'refuse' : 'answer'
    }
  })
}

function text(
  row: Record<string, unknown>,
  field: string,
  index: number,
  source: string
): string {
  const value = row[field]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${source} 第 ${index + 1} 条缺少 ${field}`)
  }
  return value
}

function countBy(values: string[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1
  return counts
}

async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

/** 全量 corpus 的 fact 总数；corpus 缺失或损坏必须显式失败，不能落 0。 */
async function corpusFactCount(dir: string): Promise<number> {
  const path = join(dir, 'full/corpus.json')
  const raw = await readFile(path, 'utf8')
  const corpus = JSON.parse(raw) as unknown
  if (!Array.isArray(corpus)) throw new Error(`${path} 顶层必须是数组`)
  return corpus.reduce((sum, doc) => {
    if (doc === null || typeof doc !== 'object' || !Array.isArray(doc.facts)) {
      throw new Error(`${path} 每个文档的 facts 必须是数组`)
    }
    return sum + doc.facts.length
  }, 0)
}
