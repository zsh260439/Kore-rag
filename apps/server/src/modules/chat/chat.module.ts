import type { AnswerGenerator } from '../runs/rag-run-executor.js'
import { DEFAULT_RETRIEVAL_CONFIG } from '../retrieval/retrieval.constants.js'
import type {
  ChunkRow,
  RetrievalConfig,
  RetrievalPort
} from '../retrieval/retrieval.types.js'
import type { RetrievalService } from '../retrieval/retrieval.service.js'
import { createRetrievalModule, createRealRetrievalModule } from '../retrieval/retrieval.module.js'
import { createRunsModule } from '../runs/runs.module.js'
import { createQueryModule } from '../query/query.module.js'
import { FIXTURE_CORPUS } from '../retrieval/fixture/fixture-corpus.js'
import { createFixtureRetrievalPort } from '../retrieval/fixture/fixture-retrieval-port.js'
import { createLlmModule } from '../llm/llm.module.js'
import { ChatService } from './chat.service.js'
import { ChatController } from './chat.controller.js'
import { MemoryRuntimeStore } from './persistence/memory-runtime-store.js'
import { PgRuntimeStore } from './persistence/pg-runtime-store.js'
import type { RuntimeStore } from './persistence/runtime-store.js'
import { createKnowledgeModule } from '../knowledge/knowledge.module.js'
import { createAIndexBuilder } from '../knowledge/a-index-builder.js'
import { createEvalModule } from '../eval/eval.module.js'
import { createSettingsModule } from '../settings/settings.module.js'
import { toRetrievalConfig } from '../settings/internal/to-retrieval-config.js'
import {
  DEFAULT_PG_URL,
  KORE_INDEX_VERSION_ID,
  KORE_KB_ID,
  KORE_SCHEMA
} from '../retrieval/pg/kore-constants.js'
import type { ChatSource } from './chat.types.js'

export interface RealPgConfig {
  schema: string
  kbId: string
  indexVersionId: string
}

export interface ChatModuleConfig {
  /** 装配级来源覆盖；缺省按是否注入夹具判定（夹具→fixture，否则 real）。 */
  source?: ChatSource
  /** 夹具语料 / 端口 / 生成器：任一显式注入时，装配强制 fixture 来源（测试固定旧语义）。 */
  corpus?: ChunkRow[]
  port?: RetrievalPort
  generator?: AnswerGenerator
  retrievalConfig?: RetrievalConfig
  configVersion?: number
  indexVersions?: string[]
  promptVersion?: string
  now?: () => string
  nowMs?: () => number
  /** 真实 PG 装配覆盖；缺省按环境变量 KORE_PG_URL 与 kore 示例库常量构建。 */
  pg?: RealPgConfig
  /** 显式注入运行时存储；缺省：fixture 回退用内存实现，real 路径用 PG 实现。 */
  store?: RuntimeStore
}

interface ScopeRow {
  id: string
  current_index_version_id: string
}

interface ScopePool {
  query(sql: string): Promise<{ rows: ScopeRow[] }>
}

/**
 * 解析对话默认检索范围：所有活跃且已有当前索引指针的知识库。
 * 写死常量只能兜底；库被重新导入后必须按 `current_index_version_id` 走，否则检索恒为空。
 */
export async function resolveActiveKbScope(
  pool: ScopePool,
  schema: string
): Promise<{ kbIds: string[]; indexVersions: string[] } | null> {
  const resolved = await pool.query(
    `SELECT id, current_index_version_id
       FROM ${schema}.knowledge_bases
      WHERE status = 'active' AND current_index_version_id IS NOT NULL
      ORDER BY updated_at DESC`
  )
  if (resolved.rows.length === 0) return null

  return {
    kbIds: resolved.rows.map((row) => String(row.id)),
    indexVersions: resolved.rows.map((row) => String(row.current_index_version_id))
  }
}

/**
 * 按指定 kbIds 解析各自的当前索引版本。
 * 多库一起检索时，版本列表必须与库一一对应；用别的库的版本去过滤会一条都查不到。
 */
export async function resolveIndexVersionsForKbs(
  pool: { query(sql: string, values: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }> },
  schema: string,
  kbIds: string[]
): Promise<string[]> {
  const rows = await pool.query(
    `SELECT current_index_version_id
       FROM ${schema}.knowledge_bases
      WHERE id::text = ANY($1::text[])
        AND status = 'active'
        AND current_index_version_id IS NOT NULL`,
    [kbIds]
  )
  return rows.rows
    .filter((row) => row.current_index_version_id !== null && row.current_index_version_id !== undefined)
    .map((row) => String(row.current_index_version_id))
}

/**
 * 对话模块装配根（composition root）：同时装配 real（真实 PG + 抽取式生成器）与
 * fixture（内存语料 + fixture 生成器）两套执行器，控制器按请求 `?source=` 选择。
 * 缺省来源为 real；显式注入夹具时强制 fixture。向量通道本期无 embedding provider，
 * embed 恒返回 null，向量通道静默空返回（诚实标注，不编造向量）。
 */
export function createChatModule(config: ChatModuleConfig = {}) {
  const now = config.now ?? (() => new Date().toISOString())
  const nowMs = config.nowMs ?? (() => Date.now())

  const harnessFixture = config.port !== undefined || config.generator !== undefined || config.corpus !== undefined
  const defaultSource: ChatSource = config.source ?? (harnessFixture ? 'fixture' : 'real')
  /** fixture 回退路径：显式 source=fixture 或注入夹具时，存储用内存实现、不挂载 knowledge。 */
  const fixtureMode = harnessFixture || defaultSource === 'fixture'

  const llm = createLlmModule()
  const query = createQueryModule()

  const fixturePort = config.port ?? createFixtureRetrievalPort(config.corpus ?? FIXTURE_CORPUS)
  const fixtureGenerator = config.generator ?? llm.fixtureGenerator

  const real = createRealRetrievalModule({
    connectionString: process.env.KORE_PG_URL ?? DEFAULT_PG_URL,
    schema: config.pg?.schema ?? KORE_SCHEMA,
    nowMs
  })
  // real 路径默认走 llm 工厂的 defaultGenerator：provider 已配置为真实 LLM，未配置诚实降级抽取式。
  const realGenerator = llm.defaultGenerator

  const fixtureRetrieval = createRetrievalModule(fixturePort, { nowMs }).service
  const realRetrieval = real.service

  const runtimeStore: RuntimeStore =
    config.store ??
    (fixtureMode
      ? new MemoryRuntimeStore()
      : new PgRuntimeStore({ pool: real.pool, schema: config.pg?.schema ?? KORE_SCHEMA }))

  const chatService = new ChatService({ now, store: runtimeStore })

  const knowledgeSchema = config.pg?.schema ?? KORE_SCHEMA
  // settings 先建：knowledge 的切块参数要从当前生效设置里读，不能再用写死的默认值。
  const settingsModule = fixtureMode
    ? undefined
    : createSettingsModule({ pool: real.pool, schema: knowledgeSchema })
  const knowledge = fixtureMode
    ? undefined
    : createKnowledgeModule({
        pool: real.pool,
        schema: knowledgeSchema,
        builder: createAIndexBuilder({ pool: real.pool, schema: knowledgeSchema, indexBuilder: real.indexBuilder }),
        retrieval: real.port,
        embeddings: real.indexBuilder,
        settings: settingsModule?.service,
        // 命中测试走与线上同一套管线（双通道 + RRF + 重排），不再只查关键词
        hitTest: real.service
      })
  const evalModule = fixtureMode
    ? undefined
    : createEvalModule({ pool: real.pool, schema: knowledgeSchema })

  /**
   * 真实来源的默认 KB / 索引版本：优先装配级配置，其次环境变量，最后代码常量。
   * 常量只是兜底；实际库可能被重新导入（40 份冒烟集 / 500 份全量集），
   * 因此服务启动时按 `current_index_version_id` 指针解析一次，避免写死 ID 与库内数据脱节。
   */
  const envKbId = process.env.KORE_KB_ID?.trim()
  const envIndexVersionId = process.env.KORE_INDEX_VERSION_ID?.trim()
  if ((envKbId === undefined) !== (envIndexVersionId === undefined)) {
    throw new Error('KORE_KB_ID 与 KORE_INDEX_VERSION_ID 必须同时设置，否则会出现知识库与索引版本错配')
  }

  const pinnedKbId = config.pg?.kbId ?? envKbId
  const pinnedIndexVersionId = config.pg?.indexVersionId ?? envIndexVersionId
  const pinnedScope = pinnedKbId !== undefined

  let realKbId = pinnedKbId ?? KORE_KB_ID
  const realIndexVersionId = pinnedIndexVersionId ?? KORE_INDEX_VERSION_ID

  const buildExecutor = (retrieval: RetrievalService, generator: AnswerGenerator) =>
    createRunsModule({
      retrieval,
      generator,
      planner: (input, rewritten) => query.service.plan(input, rewritten),
      rewrite: (value) => query.service.rewrite(value),
      config: { ...DEFAULT_RETRIEVAL_CONFIG, ...config.retrievalConfig },
      configProvider:
        settingsModule === undefined
          ? undefined
          : async () => toRetrievalConfig((await settingsModule.service.readState(realKbId)).values),
      now,
      nowMs,
      onEvent: (event) => chatService.tracker.publish(event)
    }).executor

  const executors: Record<ChatSource, ReturnType<typeof buildExecutor>> = {
    fixture: buildExecutor(fixtureRetrieval, fixtureGenerator),
    real: buildExecutor(realRetrieval, realGenerator)
  }

  const chatConfig = {
    configVersion: config.configVersion ?? 1,
    indexVersions: config.indexVersions ?? (defaultSource === 'real' ? [realIndexVersionId] : ['idx-7']),
    promptVersion: config.promptVersion ?? 'prompt-v1',
    defaultKbIds: defaultSource === 'real' ? [realKbId] : ['kb-1']
  }

  const controller = new ChatController({
    executors,
    defaultSource,
    queue: chatService.queue,
    tracker: chatService.tracker,
    attachments: chatService.attachments,
    store: runtimeStore,
    now,
      config: chatConfig,
      // 指定 kbIds 时按库解析当前索引版本；否则多库检索会拿别的库的版本去过滤，恒为空
      resolveIndexVersions: async (kbIds: string[]) => {
        // fixture 装配没有真实库；测试里的 kbIds 也不是 UUID，不能拿去查 PG
        if (fixtureMode || kbIds.length === 0) return chatConfig.indexVersions
        return resolveIndexVersionsForKbs(real.pool, knowledgeSchema, kbIds)
      }
  })

  const init = async (): Promise<void> => {
    if (runtimeStore instanceof PgRuntimeStore) await runtimeStore.ensureSchema()
    if (settingsModule !== undefined) await settingsModule.service.ensureSchema()
    if (fixtureMode || pinnedScope) return

    // 对话没有库选择器：默认覆盖所有活跃库，避免只命中其中一批语料。
    const scope = await resolveActiveKbScope(real.pool, knowledgeSchema)
    if (scope === null) return

    realKbId = scope.kbIds[0]
    chatConfig.defaultKbIds = scope.kbIds
    if (config.indexVersions === undefined) chatConfig.indexVersions = scope.indexVersions
  }

  return {
    controller,
    tracker: chatService.tracker,
    queue: chatService.queue,
    executor: executors[defaultSource],
    retrieval: defaultSource === 'real' ? realRetrieval : fixtureRetrieval,
    attachments: chatService.attachments,
    pool: real.pool,
    executors,
    store: runtimeStore,
    knowledge,
    eval: evalModule,
    settings: settingsModule,
    init
  }
}
