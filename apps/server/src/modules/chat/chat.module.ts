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

  const llm = createLlmModule()
  const query = createQueryModule()

  const fixturePort = config.port ?? createFixtureRetrievalPort(config.corpus ?? FIXTURE_CORPUS)
  const fixtureGenerator = config.generator ?? llm.fixtureGenerator

  const real = createRealRetrievalModule({
    connectionString: process.env.KORE_PG_URL ?? DEFAULT_PG_URL,
    schema: config.pg?.schema ?? KORE_SCHEMA,
    embed: () => null,
    nowMs
  })
  const realGenerator = llm.extractiveGenerator

  const fixtureRetrieval = createRetrievalModule(fixturePort, { nowMs }).service
  const realRetrieval = real.service

  const buildExecutor = (retrieval: RetrievalService, generator: AnswerGenerator) =>
    createRunsModule({
      retrieval,
      generator,
      planner: (input, rewritten) => query.service.plan(input, rewritten),
      rewrite: (value) => query.service.rewrite(value),
      config: { ...DEFAULT_RETRIEVAL_CONFIG, ...config.retrievalConfig },
      now,
      nowMs
    }).executor

  const executors: Record<ChatSource, ReturnType<typeof buildExecutor>> = {
    fixture: buildExecutor(fixtureRetrieval, fixtureGenerator),
    real: buildExecutor(realRetrieval, realGenerator)
  }

  const realKbId = config.pg?.kbId ?? KORE_KB_ID
  const realIndexVersionId = config.pg?.indexVersionId ?? KORE_INDEX_VERSION_ID

  let sequence = 0
  const chatService = new ChatService({ now, idFactory: () => `q-${(sequence += 1)}` })
  const controller = new ChatController({
    executors,
    defaultSource,
    queue: chatService.queue,
    tracker: chatService.tracker,
    attachments: chatService.attachments,
    now,
    config: {
      configVersion: config.configVersion ?? 1,
      indexVersions: config.indexVersions ?? (defaultSource === 'real' ? [realIndexVersionId] : ['idx-7']),
      promptVersion: config.promptVersion ?? 'prompt-v1',
      defaultKbIds: defaultSource === 'real' ? [realKbId] : ['kb-1']
    }
  })

  return {
    controller,
    tracker: chatService.tracker,
    queue: chatService.queue,
    executor: executors[defaultSource],
    retrieval: defaultSource === 'real' ? realRetrieval : fixtureRetrieval,
    attachments: chatService.attachments,
    pool: real.pool,
    executors
  }
}
