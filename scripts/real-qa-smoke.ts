/**
 * REAL-QA 一键真实验收（D 分区）。
 *
 * 链路：
 *  1. 子进程幂等执行 scripts/ingest-kb.ts 入库示例 KB（S1 提供；缺失或非 0 退出则本脚本非 0 退出，不伪造成功）。
 *  2. 进程内 createChatModule 默认真实装配：模块内部构建真实 PG 检索端口（BM25，embed 恒 null，向量通道诚实空返回）
 *     + ExtractiveGenerator；不注入夹具 port/generator，避免装配被强制切到 fixture 来源。
 *  3. 主问题「上传上限是多少」走完整 run（受理 → 事件流回放 → 终态）；另跑一条术语形式对照诊断查询，
 *     用于隔离“查询塑形”与“检索/生成链路”两类问题。
 *  4. 证据落盘 docs/evidence/REAL-QA-SMOKE.md 与 REAL-QA-SMOKE.json（原始 payload / 事件 / 引用 / 指标）。
 *
 * 诚实约束：PG 不可达、入库失败、未发现种子 KB/indexVersion 一律明确报错并以非 0 退出；
 * 无向量 / 无 LLM 生成 / 示例 KB / 基于检索片段拼装等缺口在证据文档中如实标注；不伪造命中与引用。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type {
  Citation,
  RetrievalHit,
  RunPayload,
  RunSpan,
  SendMessageBody
} from '@kore/share-type'
import { createChatModule, createPgPool } from '@kore/server'

type ChatModule = ReturnType<typeof createChatModule>

interface PgPoolLike {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>
  end: () => Promise<void>
}

interface DiscoveredScope {
  schema: string
  kbId: string
  indexVersionId: string
  chunkCount: number
}

interface FailOptions {
  code?: number
  defects?: string[]
}

interface CitationRow {
  n: number
  chunkId: string
  documentId: string
  documentName: string | null
  section: string | null
  score: number | null
  text: string
}

interface StageRow {
  name: string
  service: string
  status: string
  ms: number | null
}

interface MetricsRow {
  status: string
  stopEnum: string | null
  gate: string | null
  executionMetrics: {
    retrievalAttempts: number
    agentToolCalls: number
    selfCheckCount: number
    reasoningEventCount: number
    reasoningMs: number | null
  } | null
  candidateCount: number | null
  recalled: number | null
  kept: number | null
  cites: number
  citedEvidenceCount: number
  citedDocumentCount: number
  drops: { low_score: number; duplicate: number; budget: number } | null
  model: string | null
  usage: unknown
  ttft: number | null
  genMs: number | null
  stream: unknown
  stages: StageRow[]
  eventCount: number
  terminalEvent: string | null
  citationErrors: string[]
}

interface RunRecord {
  label: string
  question: string
  snapshot: Record<string, unknown>
  payload: RunPayload
  events: unknown[]
  citations: CitationRow[]
  metrics: MetricsRow
}

interface FixedDefect {
  id: string
  status: 'fixed'
  note: string
}

interface RecordRow {
  meta: { runAt: string; question: string; generator: string; note: string }
  pg: { connectionString: string; schema: string; kbId: string; indexVersionId: string; chunkCount: number; staleChunks: number }
  runs: RunRecord[]
  gaps: string[]
  defects: string[]
  fixedDefects: FixedDefect[]
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const evidenceDir = join(root, 'docs', 'evidence')

const QUESTION = '上传上限是多少'
/** 对照诊断：术语形式查询，用于验证同一装配下检索→引用→生成链路是否正常。 */
const DIAGNOSTIC_QUESTION = '上传上限 50MB'
const PG_URL_DEFAULT = 'postgres://postgres:postgres@localhost:5433/KoreAi'

function fail(message: string, options?: FailOptions): never {
  console.error(`[REAL-QA] 失败：${message}`)
  for (const defect of options?.defects ?? []) {
    console.error(`[REAL-QA] 缺陷记录：${defect}`)
  }
  process.exit(options?.code ?? 1)
}

function maskConnectionString(connectionString: string): string {
  return connectionString.replace(/:\/\/([^:]+):[^@]+@/, '://$1:****@')
}

/** 步骤 1：子进程幂等入库。 */
function runIngest(): void {
  const ingestScript = join(root, 'scripts', 'ingest-kb.ts')
  if (!existsSync(ingestScript)) {
    fail('缺少 scripts/ingest-kb.ts（S1 入库脚本未就绪）；未入库前不跑检索验收，不伪造成功')
  }
  const tsxCli = join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs')
  const result = spawnSync(process.execPath, [tsxCli, 'scripts/ingest-kb.ts'], {
    cwd: root,
    stdio: 'inherit',
    env: process.env
  })
  if (result.status !== 0) {
    fail(`scripts/ingest-kb.ts 退出码 ${result.status ?? 'null'}；入库未成功，终止验收`)
  }
}

/** 步骤 2：连通 PG 并发现 ingest 种子的 schema / KB / indexVersion。 */
async function discoverScope(pool: PgPoolLike): Promise<DiscoveredScope> {
  const candidates = await pool.query(
    `SELECT table_schema, table_name
       FROM information_schema.columns
      WHERE table_name = 'knowledge_chunks'
        AND column_name IN ('index_version_id', 'knowledge_base_id')
      GROUP BY table_schema, table_name
     HAVING count(*) = 2`
  )

  for (const row of candidates.rows) {
    const schema = String(row.table_schema)
    const scopeRows = await pool.query(
      `SELECT DISTINCT knowledge_base_id AS "kbId", index_version_id AS "indexVersionId"
         FROM "${schema}"."knowledge_chunks"`
    )
    for (const scope of scopeRows.rows) {
      const count = await pool.query(
        `SELECT count(*)::int AS n FROM "${schema}"."knowledge_chunks"
          WHERE knowledge_base_id = $1 AND index_version_id = $2`,
        [scope.kbId, scope.indexVersionId]
      )
      const chunkCount = Number(count.rows[0]?.n ?? 0)
      if (chunkCount > 0) {
        return { schema, kbId: String(scope.kbId), indexVersionId: String(scope.indexVersionId), chunkCount }
      }
    }
  }

  fail('入库后未在 PG 中发现带 index_version_id / knowledge_base_id 的种子片段；检索范围为空，终止验收')
}

function ndjsonToEvents(body: unknown): unknown[] {
  if (typeof body !== 'string') return []
  return body
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as unknown)
}

function terminalType(events: unknown[]): string | null {
  for (const event of [...events].reverse()) {
    const type = (event as { type?: string }).type
    if (typeof type === 'string' && type.startsWith('run.')) return type
  }
  return null
}

function buildRunRecord(mod: ChatModule, conversationId: string, question: string, label: string, kbId: string): Promise<RunRecord> {
  return runOne(mod, conversationId, question, label, kbId)
}

async function runOne(
  mod: ChatModule,
  conversationId: string,
  question: string,
  label: string,
  kbId: string
): Promise<RunRecord> {
  const body: SendMessageBody = {
    clientMessageId: `${conversationId}-msg`,
    query: question,
    mode: 'rag',
    think: false,
    web: false,
    rewrite: false,
    kbIds: [kbId],
    documentIds: [],
    attachments: [],
    clientConfigVersion: 1
  }
  const accepted = await mod.controller.sendMessage(conversationId, body, undefined, 'real')

  if (accepted.status !== 201) {
    fail(`[${label}] 受理失败：HTTP ${accepted.status} body=${JSON.stringify(accepted.body)}`)
  }

  const snapshot = (accepted.body as { snapshot: Record<string, unknown> }).snapshot
  const runId = String(snapshot.runId)
  const tracked = await mod.tracker.waitFor(runId)
  if (!tracked || !tracked.payload) {
    fail(`[${label}] run ${runId} 未落定 payload（status=${tracked?.status ?? 'unknown'}）`)
  }

  const streamResponse = await mod.controller.openStream(runId)
  const events = ndjsonToEvents(streamResponse.body)
  const payload = tracked.payload
  const trace = payload.trace
  const hits: RetrievalHit[] = payload.hits ?? []
  const hitsByChunk = new Map<string, RetrievalHit>(hits.map((hit) => [hit.chunkId, hit]))

  const citations: CitationRow[] = (payload.citations ?? []).map((citation: Citation) => {
    const hit = hitsByChunk.get(citation.chunkId)
    return {
      n: citation.n,
      chunkId: citation.chunkId,
      documentId: citation.documentId,
      documentName: citation.documentName ?? hit?.doc ?? null,
      section: citation.section ?? hit?.section ?? null,
      score: citation.score ?? hit?.bm25 ?? null,
      text: citation.text
    }
  })

  const stages: StageRow[] = (payload.stages ?? []).map((stage: RunSpan) => ({
    name: stage.name,
    service: stage.service,
    status: stage.status,
    ms: stage.ms
  }))

  const metrics: MetricsRow = {
    status: trace.status,
    stopEnum: trace.stopEnum,
    gate: trace.gate?.status ?? null,
    executionMetrics: trace.executionMetrics,
    candidateCount: trace.candidateCount,
    recalled: trace.recalled,
    kept: trace.kept,
    cites: trace.cites,
    citedEvidenceCount: trace.citedEvidenceCount,
    citedDocumentCount: trace.citedDocumentCount,
    drops: trace.drops,
    model: trace.model,
    usage: payload.generation?.usage ?? null,
    ttft: trace.ttft,
    genMs: payload.generation?.genMs ?? null,
    stream: payload.generation?.stream ?? null,
    stages,
    eventCount: events.length,
    terminalEvent: terminalType(events),
    citationErrors: payload.citationErrors ?? []
  }

  return { label, question, snapshot, payload, events, citations, metrics }
}

async function main(): Promise<void> {
  runIngest()

  const connectionString = process.env.KORE_PG_URL ?? PG_URL_DEFAULT
  const pool = createPgPool(connectionString) as PgPoolLike

  try {
    await pool.query('SELECT 1')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    fail(`PG 不可达（${maskConnectionString(connectionString)}）：${message}；未连接真实库，不伪造成功`)
  }

  let scope: DiscoveredScope
  try {
    scope = await discoverScope(pool)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    fail(`发现种子检索范围失败：${message}`)
  }

  const staleRows = await pool.query(
    `SELECT count(*)::int AS n FROM "${scope.schema}".knowledge_chunks c
       JOIN "${scope.schema}".knowledge_documents d ON d.id = c.document_id
      WHERE c.revision_id <> d.active_revision_id`
  )
  const staleChunks = Number(staleRows.rows[0]?.n ?? 0)

  // 默认真实装配：模块内部构建真实 PG 检索端口（BM25，embed 恒 null）+ ExtractiveGenerator。
  const mod = createChatModule({
    indexVersions: [scope.indexVersionId],
    configVersion: 1,
    promptVersion: 'real-qa-smoke'
  })

  const primary = await buildRunRecord(mod, 'conv-real-qa-1', QUESTION, '主问题（自然语言问句）', scope.kbId)
  const diagnostic = await buildRunRecord(mod, 'conv-real-qa-2', DIAGNOSTIC_QUESTION, '对照诊断（术语形式查询）', scope.kbId)

  const defects: string[] = []
  if ((primary.metrics.kept ?? 0) === 0 && (diagnostic.metrics.kept ?? 0) > 0) {
    defects.push(
      '查询塑形缺口（归 S1 评估，本脚本不代修）：自然语言问句「上传上限是多少」未经中文关键词抽取/停用词剥离，' +
      '原样进入 pdb.parse，BM25 0 命中、门禁 blocked；直连 PG 对照：「上传上限」命中 6、「上限」17、「50MB 上传上限」9 条。' +
      '同一装配下术语形式对照查询可命中并生成真实引用，说明检索/生成链路本身可用，问题集中在查询词塑形（分词/术语抽取）。'
    )
  }
  if (staleChunks > 0) {
    defects.push(
      `入库修剪缺口（归 S1 评估，本脚本不代修）：文档内容变更后旧 revision 片段未被清理，` +
      `表内残留 ${staleChunks} 条非活跃 revision 片段；检索 SQL 经 active_revision_id 过滤不参与命中，` +
      `但重复入库会持续累积陈旧行，建议入库脚本在文档更新后 prune 旧 revision 片段。`
    )
  }

  const fixedDefects: FixedDefect[] = []
  if ((primary.metrics.kept ?? 0) > 0) {
    fixedDefects.push({
      id: 'query-shaping',
      status: 'fixed',
      note: `查询塑形缺口已消除：本轮主问题 kept=${primary.metrics.kept}、cites=${primary.metrics.citedEvidenceCount}、gate=${primary.metrics.gate}；返修前自然问句 0 命中（候选/召回/保留/引用均 0，门禁 blocked）。`
    })
  }
  if (staleChunks === 0) {
    fixedDefects.push({
      id: 'revision-prune',
      status: 'fixed',
      note: '旧修订残留已收敛：本轮非活跃 revision 片段 0 条；返修前残留 59 条（检索 SQL 经 active_revision_id 过滤不参与命中）。'
    })
  }

  const record: RecordRow = {
    meta: {
      runAt: new Date().toISOString(),
      question: QUESTION,
      generator: 'extractive-evidence (ExtractiveGenerator)',
      note: '答案由真实 PG BM25 检索到的片段经 ExtractiveGenerator 本地抽取拼装；无真实 LLM、无向量通道。'
    },
    pg: {
      connectionString: maskConnectionString(connectionString),
      schema: scope.schema,
      kbId: scope.kbId,
      indexVersionId: scope.indexVersionId,
      chunkCount: scope.chunkCount,
      staleChunks
    },
    runs: [primary, diagnostic],
    gaps: [
      '无真实 embedding provider：embed 恒 null，向量通道空返回，本轮仅 BM25 单通道。',
      '无真实 LLM 生成：答案由 ExtractiveGenerator（model=extractive-evidence）基于检索片段本地抽取拼装；无 tokenizer，usage 置 null（source=unknown），ttft/genMs 为本地测量值，不是 provider 计量。',
      '示例 KB：由 scripts/ingest-kb.ts 幂等入库的 docs/migration 文档切片，不是生产语料。',
      '答案仅基于检索片段拼装，未做独立事实校验；证据不足时由门禁输出受限回答。',
      'run / 事件 / 会话历史为进程内内存登记，重启丢失；无 DB 持久化、无长连接推送。'
    ],
    defects,
    fixedDefects
  }

  mkdirSync(evidenceDir, { recursive: true })
  writeFileSync(join(evidenceDir, 'REAL-QA-SMOKE.json'), JSON.stringify(record, null, 2))
  writeFileSync(join(evidenceDir, 'REAL-QA-SMOKE.md'), renderMarkdown(record))

  for (const run of record.runs) {
    console.log(`[REAL-QA] ${run.label}`)
    console.log(`  问题：${run.question}`)
    console.log(`  终态：${run.metrics.status}（${run.metrics.terminalEvent}），gate=${run.metrics.gate}`)
    console.log(
      `  召回：候选=${run.metrics.candidateCount} 去重=${run.metrics.recalled} 保留=${run.metrics.kept}，引用证据=${run.metrics.citedEvidenceCount}`
    )
  }
  console.log('  证据：docs/evidence/REAL-QA-SMOKE.md / REAL-QA-SMOKE.json')

  await pool.end()
}

function renderMarkdown(record: RecordRow): string {
  const lines: string[] = []
  lines.push('# REAL-QA 真实验收实录')
  lines.push('')
  lines.push(`- 运行时间：${record.meta.runAt}`)
  lines.push('- 脚本：`scripts/real-qa-smoke.ts`（`pnpm demo:kb`）')
  lines.push(
    `- PG：\`${record.pg.connectionString}\`，schema=\`${record.pg.schema}\`，KB=\`${record.pg.kbId}\`，indexVersion=\`${record.pg.indexVersionId}\`，片段数=${record.pg.chunkCount}（非活跃 revision 残留 ${record.pg.staleChunks}，检索不参与命中）`
  )
  lines.push('')
  lines.push('## 1. 启动方式')
  lines.push('')
  lines.push('- 后端 HTTP（端口 3101）：入口 `startServer(3101)`（`apps/server/src/bootstrap/bootstrap.ts`，经 `@kore/server` 导出；内部 `createChatModule()` 默认 real 装配 + `createHttpServer(controller).listen(3101)`）。当前未登记独立 server start script，本地联调在装配根调用该入口即可。')
  lines.push('- 前端开发：`pnpm --filter @kore/client dev` → http://localhost:5173/')
  lines.push('')

  record.runs.forEach((run, index) => {
    lines.push(`## ${index + 2}. ${run.label}：${run.question}`)
    lines.push('')
    lines.push('- 答案全文：')
    lines.push('')
    lines.push('```')
    lines.push(run.payload.trace.ans || '（空答案）')
    lines.push('```')
    lines.push('')
    lines.push('### 引用清单')
    lines.push('')
    if (run.citations.length === 0) {
      lines.push('（本轮无合法引用映射）')
    } else {
      lines.push('| 编号 | 文档 | 章节 | BM25 score | chunkId | 片段 |')
      lines.push('| --- | --- | --- | --- | --- | --- |')
      for (const citation of run.citations) {
        const text = citation.text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').slice(0, 120)
        const score = citation.score === null ? '—' : citation.score.toFixed(2)
        lines.push(`| [${citation.n}] | ${citation.documentName ?? '—'} | ${citation.section ?? '—'} | ${score} | \`${citation.chunkId}\` | ${text} |`)
      }
    }
    lines.push('')
    lines.push('### 真实指标')
    lines.push('')
    lines.push('| 指标 | 值 |')
    lines.push('| --- | --- |')
    lines.push(`| 终态 status | ${run.metrics.status} |`)
    lines.push(`| 终态事件 | ${run.metrics.terminalEvent} |`)
    lines.push(`| stopReason | ${run.metrics.stopEnum ?? '—'} |`)
    lines.push(`| gate | ${run.metrics.gate ?? '—'} |`)
    lines.push(`| retrievalAttempts | ${run.metrics.executionMetrics?.retrievalAttempts ?? '—'} |`)
    lines.push(`| candidateCount | ${run.metrics.candidateCount ?? '—'} |`)
    lines.push(`| recalled | ${run.metrics.recalled ?? '—'} |`)
    lines.push(`| kept | ${run.metrics.kept ?? '—'} |`)
    lines.push(`| cites（标记次数） | ${run.metrics.cites ?? '—'} |`)
    lines.push(`| citedEvidenceCount | ${run.metrics.citedEvidenceCount ?? '—'} |`)
    lines.push(`| citedDocumentCount | ${run.metrics.citedDocumentCount ?? '—'} |`)
    lines.push(`| citationErrors | ${JSON.stringify(run.metrics.citationErrors)} |`)
    lines.push(`| drops | ${JSON.stringify(run.metrics.drops)} |`)
    lines.push(`| model | ${run.metrics.model ?? '—'} |`)
    lines.push(`| usage | ${JSON.stringify(run.metrics.usage)} |`)
    lines.push(`| ttft / genMs | ${run.metrics.ttft ?? '—'} / ${run.metrics.genMs ?? '—'} |`)
    lines.push(`| stream | ${JSON.stringify(run.metrics.stream)} |`)
    lines.push(`| 事件数 | ${run.metrics.eventCount} |`)
    lines.push('')
    lines.push('#### 阶段 span')
    lines.push('')
    lines.push('| span | service | status | ms |')
    lines.push('| --- | --- | --- | --- |')
    for (const stage of run.metrics.stages) {
      lines.push(`| ${stage.name} | ${stage.service} | ${stage.status} | ${stage.ms ?? '—'} |`)
    }
    lines.push('')
  })

  const gapSection = record.runs.length + 2
  lines.push(`## ${gapSection}. 诚实缺口`)
  lines.push('')
  for (const gap of record.gaps) {
    lines.push(`- ${gap}`)
  }
  lines.push('')
  lines.push(`## ${gapSection + 1}. 缺陷记录`)
  lines.push('')
  if (record.defects.length === 0) {
    lines.push('（本轮运行未记录他人代码缺陷）')
  } else {
    for (const defect of record.defects) lines.push(`- ${defect}`)
  }
  lines.push('')
  lines.push(`## ${gapSection + 2}. 已修复对照（本轮复测）`)
  lines.push('')
  if (record.fixedDefects.length === 0) {
    lines.push('（无本轮复测确认已修复的历史缺陷）')
  } else {
    for (const fixed of record.fixedDefects) {
      lines.push(`- **[${fixed.id}] ${fixed.status}**：${fixed.note}`)
    }
  }
  lines.push('')
  return lines.join('\n')
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error)
  fail(`未捕获异常：${message}`)
})
