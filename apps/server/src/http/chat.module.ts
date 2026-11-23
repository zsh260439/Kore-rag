import type { AnswerGenerator } from '../modules/runs/rag-run-executor.js'
import { RagRunExecutor } from '../modules/runs/rag-run-executor.js'
import { RunQueue } from '../modules/chat/run-queue.js'
import { DEFAULT_RETRIEVAL_CONFIG } from '../modules/retrieval/retrieval.constants.js'
import type {
  ChunkRow,
  RetrievalConfig,
  RetrievalPort
} from '../modules/retrieval/retrieval.types.js'
import { RetrievalService } from '../modules/retrieval/retrieval.service.js'
import { createFixedPlan } from '../modules/query/fixed-plan.js'
import { rewriteOnce } from '../modules/query/rewrite.service.js'
import { FIXTURE_CORPUS } from './fixture-corpus.js'
import { createFixtureRetrievalPort } from './fixture-retrieval-port.js'
import { createFixtureGenerator } from './fixture-generator.js'
import { RunTracker } from './run-tracker.js'
import { AttachmentStore } from './attachment-store.js'
import { ChatController } from './chat.controller.js'

export interface ChatModuleConfig {
  corpus?: ChunkRow[]
  port?: RetrievalPort
  generator?: AnswerGenerator
  retrievalConfig?: RetrievalConfig
  configVersion?: number
  indexVersions?: string[]
  promptVersion?: string
  now?: () => string
  nowMs?: () => number
}

/**
 * 装配根（composition root）：把既有领域服务接到控制器上。
 * 默认注入内存 fixture 端口与 fixture 生成器；T-15 起可替换为真实 PG 端口适配器。
 */
export function createChatModule(config: ChatModuleConfig = {}) {
  const now = config.now ?? (() => new Date().toISOString())
  const nowMs = config.nowMs ?? (() => Date.now())
  const port = config.port ?? createFixtureRetrievalPort(config.corpus ?? FIXTURE_CORPUS)
  const retrieval = new RetrievalService(port, { nowMs })
  const generator = config.generator ?? createFixtureGenerator()
  const executor = new RagRunExecutor({
    retrieval,
    generator,
    planner: createFixedPlan,
    rewrite: rewriteOnce,
    config: { ...DEFAULT_RETRIEVAL_CONFIG, ...config.retrievalConfig },
    now,
    nowMs
  })

  let sequence = 0
  const idFactory = () => `q-${(sequence += 1)}`
  const queue = new RunQueue({ now, idFactory })
  const tracker = new RunTracker()
  const attachments = new AttachmentStore(now)
  const controller = new ChatController({
    queue,
    tracker,
    executor,
    attachments,
    now,
    config: {
      configVersion: config.configVersion ?? 1,
      indexVersions: config.indexVersions ?? ['idx-7'],
      promptVersion: config.promptVersion ?? 'prompt-v1'
    }
  })

  return { controller, tracker, queue, executor, retrieval, attachments }
}
