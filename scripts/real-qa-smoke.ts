/**
 * REAL-QA 一键真实验收（D 分区，双用例口径）。
 *
 * 语料基线（A 分区完工后）：真实语料迁移入库，kore 30 文档 / 30 片段 / 30 条 1024 维向量，
 * public 原样未动；旧示例库（14 文档 / 334 片段）已被替换，不再作为验收基准。
 *
 * 链路：
 *  1. 子进程幂等执行 scripts/ingest-kb.ts 入库真实 KB（缺失或非 0 退出则本脚本非 0 退出，不伪造成功）。
 *  2. 进程内 createChatModule 默认真实装配：模块内部构建真实 PG 检索端口（BM25 + 真实 embedding 向量通道，
 *     provider 不可用时诚实空返回）；生成器取 llm 工厂 defaultGenerator（provider 已配置→真实 LLM，
 *     未配置→诚实降级抽取式）；run / 事件 / 终态 payload 经 PgRuntimeStore 落 PG kore schema。不注入夹具。
 *  3. 双用例：
 *     ① 主用例「接口版本与兼容规则」：真实语料支撑问题，断言真实检索计数（候选/召回/保留 > 0）与
 *        答案引用真实文档；Top1 命中（文档 / BM25 / 向量距离 / 命中通道）如实上报，不硬编码 gate=pass。
 *     ② 诚实降级用例「上传上限是多少」：语料不含该条目，断言答案按证据不足口径作答，
 *        绝不出现编造的 50MB 或具体上传上限数值。
 *  4. 证据落盘 docs/evidence/REAL-QA-SMOKE.md 与 REAL-QA-SMOKE.json（原始 payload / 事件序列 / 引用 /
 *     指标 / 持久化读回 / 双用例断言结果）。
 *
 * 诚实约束：PG 不可达、入库失败、未发现种子 KB/indexVersion 一律明确报错并以非 0 退出；
 * 无向量 / LLM 未配置 / 降级拼装等缺口在证据文档中如实标注；不伪造命中、引用、usage 与持久化读回。
 * 密钥纪律：只读引用原项目 .env.local，不复制进仓库、不写日志、不入库、不提交。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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
type RunRole = 'main' | 'honest'

interface PgPoolLike {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>
  end: () => Promise<void>
}

interface DiscoveredScope {
  schema: string
  kbId: string
  indexVersionId: string
  chunkCount: number
  documentCount: number
  embeddingCount: number
  embeddingDim: number | null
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

interface PersistedReadback {
  persisted: boolean
  status: string | null
  eventCount: number
  eventCountMatch: boolean
}

interface TopHitRow {
  doc: string | null
  section: string | null
  bm25: number | null
  vec: number | null
  matchedBy: string[]
}

interface GuardRow {
  fabricatedLimit: boolean
  matchedText: string | null
  answer: string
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
  eventSequence: string[]
  terminalEvent: string | null
  citationErrors: string[]
  persisted: PersistedReadback
  topHit: TopHitRow | null
  retrievalOk: boolean
  guard: GuardRow
}

interface RunRecord {
  role: RunRole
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
  pg: {
    connectionString: string
    schema: string
    kbId: string
    indexVersionId: string
    chunkCount: number
    documentCount: number
    embeddingCount: number
    embeddingDim: number | null
    staleChunks: number
    baselineNote: string
  }
  runs: RunRecord[]
  gaps: string[]
  defects: string[]
  fixedDefects: FixedDefect[]
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const evidenceDir = join(root, 'docs', 'evidence')
/** 终态 finalizeRun 为 fire-and-forget 落库；读回前短暂等待提交可见，避免读后写误报。 */
const SETTLE_MS = 1500
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** 主用例：真实语料支撑的接口规范问题。 */
const MAIN_QUESTION = '接口版本与兼容规则'
/** 诚实降级用例：语料不含上传上限条目，必须按证据不足口径作答，不得编造数值。 */
const HONEST_QUESTION = '上传上限是多少'
const PG_URL_DEFAULT = 'postgres://postgres:postgres@localhost:5433/KoreAi'
/** 只读参考 env（原项目 .env.local）；不复制进仓库，进程内读取。 */
const ENV_FILE_DEFAULT = 'C:\\Users\\123\\Desktop\\Mustfollow-prompt\\apps\\server\\.env.local'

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

function parseEnvFile(source: string): Record<string, string> {
  const parsed: Record<string, string> = {}
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex === -1) continue
    const key = line.slice(0, eqIndex).trim()
    const value = line.slice(eqIndex + 1).trim()
    if (key) parsed[key] = value
  }
  return parsed
}

/** 只读加载参考 env：process.env 显式注入优先；不写回文件。 */
function loadReferenceEnv(): void {
  const envPath = process.env.KORE_PROVIDER_ENV_FILE?.trim() || ENV_FILE_DEFAULT
  if (!existsSync(envPath)) return
  const parsed = parseEnvFile(readFileSync(envPath, 'utf8'))
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] === undefined) process.env[key] = value
  }
  if (!process.env.KORE_PG_URL && parsed.DATABASE_URL) process.env.KORE_PG_URL = parsed.DATABASE_URL
  process.env.KORE_PROVIDER_ENV_FILE = envPath
}

/** 步骤 1：子进程幂等入库。 */
function runIngest(): void {
  const ingestScript = join(root, 'scripts', 'ingest-kb.ts')
  if (!existsSync(ingestScript)) {
    fail('缺少 scripts/ingest-kb.ts（入库脚本未就绪）；未入库前不跑检索验收，不伪造成功')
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

/** 步骤 2：连通 PG 并发现 ingest 种子的 schema / KB / indexVersion / 语料计数。 */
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
        const docCount = await pool.query(
          `SELECT count(*)::int AS n FROM "${schema}"."knowledge_documents"
            WHERE knowledge_base_id = $1 AND deleted_at IS NULL`,
          [scope.kbId]
        )
        const vectorRows = await pool.query(
          `SELECT count(*)::int AS n, vector_dims(embedding) AS dim
             FROM "${schema}"."knowledge_chunks"
            WHERE embedding IS NOT NULL GROUP BY 2`
        )
        const vectorRow = vectorRows.rows[0]
        return {
          schema,
          kbId: String(scope.kbId),
          indexVersionId: String(scope.indexVersionId),
          chunkCount,
          documentCount: Number(docCount.rows[0]?.n ?? 0),
          embeddingCount: Number(vectorRow?.n ?? 0),
          embeddingDim: vectorRow?.dim === undefined ? null : Number(vectorRow.dim)
        }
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

/** 编造防护：出现 50MB 或在“上传上限”后跟随具体数值即判为编造。 */
function detectFabrication(answer: string): { fabricatedLimit: boolean; matchedText: string | null } {
  const mbMatch = answer.match(/50\s*MB/i)
  if (mbMatch) return { fabricatedLimit: true, matchedText: mbMatch[0] }
  const limitMatch = answer.match(/上传(大小|次数)?上限[是为约约]?\s*\d+\s*(MB|次)/)
  if (limitMatch) return { fabricatedLimit: true, matchedText: limitMatch[0] }
  return { fabricatedLimit: false, matchedText: null }
}

async function runOne(
  mod: ChatModule,
  conversationId: string,
  question: string,
  label: string,
  role: RunRole,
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
  const answer = String(trace.ans ?? '')

  // 持久化读回：等待终态落库提交可见后，从 PG store 反读 run 行与事件，与内存登记比对，不把未落库当成功。
  await sleep(SETTLE_MS)
  const persistedRun = await mod.store.loadRun(runId).catch(() => undefined)
  const persistedEvents = await mod.store.listEvents(runId).catch(() => [])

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

  const topHit: TopHitRow | null =
    hits[0] === undefined
      ? null
      : {
          doc: hits[0].doc ?? null,
          section: hits[0].section ?? null,
          bm25: hits[0].bm25 ?? null,
          vec: hits[0].vec ?? null,
          matchedBy: hits[0].matchedBy ?? []
        }

  const kept = trace.kept ?? 0
  const citedEvidenceCount = trace.citedEvidenceCount ?? 0
  const guard = detectFabrication(answer)

  const metrics: MetricsRow = {
    status: trace.status,
    stopEnum: trace.stopEnum,
    gate: trace.gate?.status ?? null,
    executionMetrics: trace.executionMetrics,
    candidateCount: trace.candidateCount,
    recalled: trace.recalled,
    kept: trace.kept,
    cites: trace.cites,
    citedEvidenceCount,
    citedDocumentCount: trace.citedDocumentCount,
    drops: trace.drops,
    model: trace.model,
    usage: payload.generation?.usage ?? null,
    ttft: trace.ttft,
    genMs: payload.generation?.genMs ?? null,
    stream: payload.generation?.stream ?? null,
    stages,
    eventCount: events.length,
    eventSequence: events.map((event) => (event as { type?: string }).type ?? 'unknown'),
    terminalEvent: terminalType(events),
    citationErrors: payload.citationErrors ?? [],
    persisted: {
      persisted: persistedRun !== undefined,
      status: persistedRun?.status ?? null,
      eventCount: persistedEvents.length,
      eventCountMatch: persistedEvents.length === events.length
    },
    topHit,
    retrievalOk: kept > 0 && citedEvidenceCount > 0,
    guard: { fabricatedLimit: guard.fabricatedLimit, matchedText: guard.matchedText, answer }
  }

  return { role, label, question, snapshot, payload, events, citations, metrics }
}

async function main(): Promise<void> {
  loadReferenceEnv()
  runIngest()

  const connectionString = process.env.KORE_PG_URL ?? process.env.DATABASE_URL ?? PG_URL_DEFAULT
  const pool = createPgPool(connectionString) as PgPoolLike

  try {
    await pool.query('SELECT 1')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    fail(`PG 不可达（${maskConnectionString(connectionString)}）：${message}；未连接真实库，不伪造成功`)
  }

  // 固定 run_id 在多次脚本调用间复用；先清掉本脚本历史残留行（事件随外键级联删除），避免 ON CONFLICT 保留旧 seq 造成读回误报。
  await pool.query(`DELETE FROM kore.runs WHERE conversation_id LIKE 'conv-real-qa-%'`)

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

  // 默认真实装配：模块内部构建真实 PG 检索端口；生成器取 llm 工厂 defaultGenerator（真实 LLM 或诚实降级）。
  const mod = createChatModule({
    indexVersions: [scope.indexVersionId],
    configVersion: 1,
    promptVersion: 'real-qa-smoke'
  })

  const primary = await runOne(mod, 'conv-real-qa-1', MAIN_QUESTION, '主用例（真实语料支撑）', 'main', scope.kbId)
  const honest = await runOne(mod, 'conv-real-qa-2', HONEST_QUESTION, '诚实降级用例（证据不足）', 'honest', scope.kbId)

  // 主用例硬断言：真实检索保留 > 0 且答案引用真实文档；不达标即非 0 退出，不伪造成功。
  if (!primary.metrics.retrievalOk) {
    fail(
      `主用例真实检索未达标：kept=${primary.metrics.kept}、引用证据=${primary.metrics.citedEvidenceCount}；` +
        '语料支撑问题未取回可引用片段，不伪造成功',
      { defects: [`主用例「${MAIN_QUESTION}」retrievalOk=false（候选=${primary.metrics.candidateCount}，召回=${primary.metrics.recalled}，保留=${primary.metrics.kept}，引用=${primary.metrics.citedEvidenceCount}）`] }
    )
  }
  // 诚实降级硬断言：证据不足口径下不得编造上传上限 / 50MB。
  if (honest.metrics.guard.fabricatedLimit) {
    fail(
      `诚实降级用例答案出现编造的上传上限（匹配片段=${honest.metrics.guard.matchedText}）；违反证据不足口径`
    )
  }

  const defects: string[] = []
  if (staleChunks > 0) {
    defects.push(
      `入库修剪缺口（归 A 入库链路评估，本脚本不代修）：文档内容变更后旧 revision 片段未被清理，` +
        `表内残留 ${staleChunks} 条非活跃 revision 片段；检索 SQL 经 active_revision_id 过滤不参与命中，` +
        `但重复入库会持续累积陈旧行，建议入库脚本在文档更新后 prune 旧 revision 片段。`
    )
  }
  for (const run of [primary, honest]) {
    if (!run.metrics.persisted.eventCountMatch) {
      defects.push(
        `持久化读回事件数不一致（归 C 持久化边界，本脚本不代修）：${run.label} 流内事件=${run.metrics.eventCount}，` +
          `PG 读回=${run.metrics.persisted.eventCount}；需核查 appendEvent 异步落库与终态 finalize 的时序。`
      )
    }
    if (run.metrics.persisted.persisted && run.metrics.persisted.status !== run.metrics.status) {
      defects.push(
        `run 行终态状态未对齐（归 C 持久化边界）：${run.label} trace.status=${run.metrics.status}，` +
          `PG 读回 status=${run.metrics.persisted.status}；需核查 finalizeRun 状态回写。`
      )
    }
  }

  const fixedDefects: FixedDefect[] = []
  if (staleChunks === 0) {
    fixedDefects.push({
      id: 'revision-prune',
      status: 'fixed',
      note: '旧修订残留已收敛：本轮非活跃 revision 片段 0 条。'
    })
  }

  const primaryUsage = primary.metrics.usage as { source?: string } | null
  const generatorNote =
    primaryUsage?.source === 'provider'
      ? `真实 LLM 生成：model=${primary.metrics.model}，usage 来自 provider 响应（source=provider）。`
      : `诚实降级抽取式生成器（model=${primary.metrics.model}）；usage 本地置 null（source=unknown），未调用大模型。`

  const record: RecordRow = {
    meta: {
      runAt: new Date().toISOString(),
      question: MAIN_QUESTION,
      generator: primary.metrics.model ?? 'unknown',
      note: generatorNote
    },
    pg: {
      connectionString: maskConnectionString(connectionString),
      schema: scope.schema,
      kbId: scope.kbId,
      indexVersionId: scope.indexVersionId,
      chunkCount: scope.chunkCount,
      documentCount: scope.documentCount,
      embeddingCount: scope.embeddingCount,
      embeddingDim: scope.embeddingDim,
      staleChunks,
      baselineNote:
        '语料基线替换：旧示例库（14 文档 / 334 片段）已被真实语料替换；本轮 kore ' +
        `${scope.documentCount} 文档 / ${scope.chunkCount} 片段 / ${scope.embeddingCount} 条 ${scope.embeddingDim ?? '—'} 维向量，public 原样未动。`
    },
    runs: [primary, honest],
    gaps: [
      '向量通道按 EMBEDDING_* 环境配置装配；embedding provider 不可用 / 异常时诚实空返回，本轮实际通道以 trace.hits[].matchedBy 为准（未配置时仅 BM25 单通道）。',
      '生成器按 provider 配置选择：已配置走真实 LLM（usage.source=provider）；未配置或调用失败诚实降级抽取式或落 err 终态，不静默成功、不伪造 usage。',
      'run / 事件 / 终态 payload 经 PgRuntimeStore 落 PG kore schema；各 run 的持久化读回结果见 metrics.persisted 字段。',
      '事件流经 tracker.subscribe 长连接 NDJSON 推送；本脚本进程内回放事件序列（eventSequence），浏览器逐 delta 实测见 docs/evidence/ui/。',
      '示例 KB：由 scripts/ingest-kb.ts 幂等迁移的原项目真实文档切片，不是生产语料。',
      '答案仅基于检索片段 / provider 生成，未做独立外部事实校验；证据不足时由门禁输出受限回答。'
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
    console.log(`  断言：retrievalOk=${run.metrics.retrievalOk}，编造防护=${!run.metrics.guard.fabricatedLimit}`)
    console.log(
      `  持久化读回：persisted=${run.metrics.persisted.persisted} status=${run.metrics.persisted.status} 事件=${run.metrics.persisted.eventCount}（匹配=${run.metrics.persisted.eventCountMatch}）`
    )
  }
  console.log('  证据：docs/evidence/REAL-QA-SMOKE.md / REAL-QA-SMOKE.json')

  await pool.end()
}

function renderMarkdown(record: RecordRow): string {
  const lines: string[] = []
  lines.push('# REAL-QA 真实验收实录（双用例）')
  lines.push('')
  lines.push(`- 运行时间：${record.meta.runAt}`)
  lines.push('- 脚本：`scripts/real-qa-smoke.ts`')
  lines.push(`- 生成器：${record.meta.generator}（${record.meta.note}）`)
  lines.push(
    `- PG：\`${record.pg.connectionString}\`，schema=\`${record.pg.schema}\`，KB=\`${record.pg.kbId}\`，indexVersion=\`${record.pg.indexVersionId}\``
  )
  lines.push(`- ${record.pg.baselineNote}`)
  lines.push('')
  lines.push('## 1. 启动方式')
  lines.push('')
  lines.push('- 本脚本为进程内真实验收：`createChatModule()` 默认 real 装配（真实 PG 检索端口 + llm 工厂 defaultGenerator + PgRuntimeStore），不经 HTTP 端口。')
  lines.push('- 浏览器逐 delta 实测在独立 3102 后端实例 + 独立前端实例上进行，截图见 `docs/evidence/ui/`；Main 的 3101 未被打扰。')
  lines.push('')

  record.runs.forEach((run, index) => {
    const roleTag = run.role === 'main' ? '主用例（真实语料支撑）' : '诚实降级用例（证据不足）'
    lines.push(`## ${index + 2}. ${roleTag}：${run.question}`)
    lines.push('')
    lines.push('- 答案全文：')
    lines.push('')
    lines.push('```')
    lines.push(run.metrics.guard.answer || '（空答案）')
    lines.push('```')
    lines.push('')
    if (run.metrics.topHit) {
      const topHit = run.metrics.topHit
      lines.push(`- Top1 命中：${topHit.doc ?? '—'}（章节 ${topHit.section ?? '—'}），BM25=${topHit.bm25 === null ? '—' : topHit.bm25.toFixed(2)}，向量距离=${topHit.vec === null ? '—' : topHit.vec.toFixed(4)}，通道=[${topHit.matchedBy.join(', ')}]`)
      lines.push('')
    }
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
    lines.push('### 真实指标与断言')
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
    lines.push(`| 事件序列 | ${run.metrics.eventSequence.join(' → ')} |`)
    lines.push(
      run.role === 'honest'
        ? `| 检索断言 retrievalOk | 不作硬断言（kept>0 且引用证据>0；弱相关片段的引用映射随 LLM 输出浮动，本轮=${run.metrics.retrievalOk ? '通过' : '未通过'}） |`
        : `| 检索断言 retrievalOk | ${run.metrics.retrievalOk ? '通过' : '未通过'}（kept>0 且引用证据>0） |`
    )
    lines.push(`| 编造防护 | ${run.metrics.guard.fabricatedLimit ? `未通过（匹配 ${run.metrics.guard.matchedText}）` : '通过（未出现 50MB / 具体上限数值）'} |`)
    lines.push(
      `| 持久化读回 | persisted=${run.metrics.persisted.persisted}，status=${run.metrics.persisted.status ?? '—'}，事件=${run.metrics.persisted.eventCount}，匹配=${run.metrics.persisted.eventCountMatch} |`
    )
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
