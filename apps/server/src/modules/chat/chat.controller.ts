import type {
  AttachmentUploadBody,
  RunCancelBody,
  SendMessageBody,
  SendMessageContext
} from '@kore/share-type'
import {
  API_ERROR,
  CURRENT_API_VERSION,
  RunOptionError,
  parseSendMessage,
  queueSnapshotOf
} from '@kore/share-type'
import type { RagRunExecutor } from '../runs/rag-run-executor.js'
import { toNdjson } from '../runs/run-event-writer.js'
import type { RunView, TrackedRun, RunTracker } from '../runs/run-tracker.js'
import type { QueuedRun, RunQueue } from './run-queue.js'
import type { ChatSource } from './chat.types.js'
import type { AttachmentStore } from './attachment-store.js'
import type { RuntimeStore } from './persistence/runtime-store.js'
import { listConversationMessages, summarizeConversations, summarizeRuns } from './history-read-model.js'

export interface HttpResponse {
  status: number
  body: unknown
  contentType: 'application/json' | 'application/x-ndjson'
}

interface ChatControllerDeps {
  executors: Record<ChatSource, RagRunExecutor>
  /** 装配级默认来源：测试夹具强制 fixture；生产装配默认为 real。 */
  defaultSource: ChatSource
  queue: RunQueue
  tracker: RunTracker
  attachments: AttachmentStore
  store: RuntimeStore
  now: () => string
  config: {
    configVersion: number
    indexVersions: string[]
    promptVersion: string
    defaultKbIds: string[]
  }
  /**
   * 按请求的 kbIds 解析各自的当前索引版本。
   * 缺省时退回装配级的 indexVersions：多库一起检索时版本与库对不上会一条都查不到，
   * 所以指定了 kbIds 就必须按库解析。
   */
  resolveIndexVersions?: (kbIds: string[]) => Promise<string[]>
}

/**
 * 对话 HTTP 控制器：只做输入边界校验、队列派发与后台执行接线，
 * 检索/计划/生成算法全部委托既有领域层，不在此新增规则。
 * run / 事件 / 历史 / 附件元数据经 RuntimeStore 落 PG；存活项优先取进程内登记。
 */
export class ChatController {
  constructor(private readonly deps: ChatControllerDeps) {}

  /** POST /api/conversations/:conversationId/messages?source=real|fixture */
  async sendMessage(
    conversationId: string,
    body: SendMessageBody,
    _idempotencyKey?: string,
    source?: ChatSource
  ): Promise<HttpResponse> {
    const resolvedSource: ChatSource = source ?? this.deps.defaultSource
    const effectiveBody: SendMessageBody = body.kbIds?.length
      ? body
      : { ...body, kbIds: this.deps.config.defaultKbIds }
    const indexVersions = await this.resolveIndexVersions(effectiveBody.kbIds ?? [])
    const queued = this.enqueue(conversationId, effectiveBody, resolvedSource, indexVersions)
    if (queued instanceof RunOptionError) return this.runOptionError(queued)
    if (queued instanceof Error) throw queued

    const context: SendMessageContext = {
      apiVersion: CURRENT_API_VERSION,
      conversationId,
      runId: queued.snapshot.runId,
      configVersion: this.deps.config.configVersion,
      indexVersions,
      promptVersion: this.deps.config.promptVersion
    }
    const parsed = parseSendMessage(effectiveBody, context)
    if (!parsed.ok) {
      this.deps.queue.cancel(queued.queueId)
      return { status: parsed.status, body: parsed, contentType: 'application/json' }
    }
    const snapshot = parsed.snapshot

    if (this.deps.queue.hasActive(conversationId)) {
      const queueSnapshot = queueSnapshotOf(snapshot, {
        queueId: queued.queueId,
        status: 'wait',
        position: queued.position,
        enqueuedAt: queued.createdAt
      })
      return { status: 202, body: queueSnapshot, contentType: 'application/json' }
    }

    const dispatched = this.deps.queue.dispatchNext(conversationId)
    if (dispatched === null) {
      return this.internalError('队列派发失败：没有可派发的等待项')
    }

    const controller = new AbortController()
    const tracked = await this.deps.tracker.register({
      runId: snapshot.runId,
      queueId: queued.queueId,
      conversationId,
      source: resolvedSource,
      snapshot,
      controller
    })
    void this.runInBackground(tracked, resolvedSource)

    return { status: 201, body: { ok: true, snapshot }, contentType: 'application/json' }
  }

  /** POST /api/chat/stream：订阅已持久化事件，NDJSON 逐行返回。 */
  async openStream(runId: string): Promise<HttpResponse> {
    if (!runId.trim()) {
      return this.invalidInput('缺少 runId')
    }
    let events = this.deps.tracker.listEvents(runId)
    if (events.length === 0) {
      events = await this.deps.store.listEvents(runId)
    }
    if (events.length === 0) {
      const known = await this.deps.store.loadRun(runId)
      if (known === undefined) return this.notFound(API_ERROR.runNotFound)
    }
    return { status: 200, body: toNdjson(events), contentType: 'application/x-ndjson' }
  }

  /** POST /api/runs/:runId/cancel：abort 活跃 run，终态由执行器落定。 */
  cancelRun(runId: string, _body: RunCancelBody): HttpResponse {
    const run = this.deps.tracker.attach(runId)
    if (run === undefined) {
      return this.notFound(API_ERROR.runNotFound)
    }
    this.deps.tracker.cancel(runId)
    return { status: 200, body: { ok: true, runId, cancelled: true }, contentType: 'application/json' }
  }

  /** GET /api/runs/:runId：读取已落定 payload；运行中 payload 为 null。 */
  async getRun(runId: string): Promise<HttpResponse> {
    const live = this.deps.tracker.attach(runId)
    if (live !== undefined) {
      return {
        status: 200,
        body: { ok: true, status: live.status, payload: live.payload },
        contentType: 'application/json'
      }
    }
    const persisted = await this.deps.store.loadRun(runId)
    if (persisted === undefined) {
      return this.notFound(API_ERROR.runNotFound)
    }
    return {
      status: 200,
      body: { ok: true, status: persisted.status, payload: persisted.payload },
      contentType: 'application/json'
    }
  }

  /** GET /api/conversations：会话摘要列表（存活登记 + 持久化行合并派生）。 */
  async listConversations(): Promise<HttpResponse> {
    const views = await this.runViews()
    const conversations = summarizeConversations(views)
    return { status: 200, body: { ok: true, conversations }, contentType: 'application/json' }
  }

  /** GET /api/conversations/:conversationId/messages：会话消息配对历史。 */
  async listConversationMessages(conversationId: string): Promise<HttpResponse> {
    const views = await this.runViews()
    const messages = listConversationMessages(views, conversationId)
    if (messages === null) return this.notFound(API_ERROR.notFound)
    return { status: 200, body: { ok: true, messages }, contentType: 'application/json' }
  }

  /** GET /api/runs：run 列表摘要，供链路追踪面板索引。 */
  async listRuns(): Promise<HttpResponse> {
    const views = await this.runViews()
    const runs = summarizeRuns(views)
    return { status: 200, body: { ok: true, runs }, contentType: 'application/json' }
  }

  /** POST /api/chat/attachments：登记附件元数据（落 PG 元数据或内存 fixture，均不落盘内容）。 */
  uploadAttachment(body: AttachmentUploadBody): HttpResponse {
    const result = this.deps.attachments.upload(body)
    if (!result.ok) {
      return {
        status: 400,
        body: { ok: false, status: 400, code: result.code, message: result.message },
        contentType: 'application/json'
      }
    }
    return { status: 201, body: { ok: true, attachment: result.record }, contentType: 'application/json' }
  }

  /** 存活登记优先；缺失回退持久化行，投影为历史读模型视图。 */
  private async runViews(): Promise<RunView[]> {
    const live = this.deps.tracker.list()
    const persisted = await this.deps.store.loadAllRuns()
    const byId = new Map<string, RunView>(live.map((run) => [run.runId, run]))
    for (const row of persisted) {
      if (!byId.has(row.runId)) {
        byId.set(row.runId, {
          runId: row.runId,
          conversationId: row.conversationId,
          snapshot: row.snapshot,
          status: row.status,
          events: [],
          payload: row.payload
        })
      }
    }
    return [...byId.values()]
  }

  private enqueue(
    conversationId: string,
    body: SendMessageBody,
    source: ChatSource,
    indexVersions: string[]
  ): QueuedRun | Error {
    try {
      return this.deps.queue.enqueue({
        conversationId,
        query: body.query ?? '',
        options: {
          mode: body.mode ?? 'rag',
          think: body.think ?? false,
          web: body.web ?? false,
          rewrite: body.rewrite ?? false
        },
        source,
        kbIds: body.kbIds?.length ? body.kbIds : this.deps.config.defaultKbIds,
        documentIds: body.documentIds ?? [],
        configVersion: this.deps.config.configVersion,
        indexVersions,
        promptVersion: this.deps.config.promptVersion
      })
    } catch (error) {
      return error instanceof Error ? error : new Error('入队失败')
    }
  }

  /** 指定了库就按库解析版本；没指定走装配级默认范围。 */
  private async resolveIndexVersions(kbIds: string[]): Promise<string[]> {
    if (this.deps.resolveIndexVersions === undefined) return this.deps.config.indexVersions
    return this.deps.resolveIndexVersions(kbIds)
  }

  private async runInBackground(tracked: TrackedRun, source: ChatSource): Promise<void> {
    try {
      const execution = await this.deps.executors[source].execute(tracked.snapshot, tracked.controller.signal)
      this.deps.tracker.complete(
        tracked.runId,
        execution.events,
        execution.payload,
        execution.payload.trace.status
      )
    } finally {
      this.deps.queue.complete(tracked.queueId)
    }
  }

  private runOptionError(error: RunOptionError): HttpResponse {
    return {
      status: 400,
      body: { ok: false, status: 400, code: error.code, message: error.message },
      contentType: 'application/json'
    }
  }

  private invalidInput(message: string): HttpResponse {
    return {
      status: 400,
      body: { ok: false, status: 400, code: API_ERROR.invalidInput, message },
      contentType: 'application/json'
    }
  }

  private notFound(code: string): HttpResponse {
    return {
      status: 404,
      body: { ok: false, status: 404, code, message: '资源不存在' },
      contentType: 'application/json'
    }
  }

  private internalError(message: string): HttpResponse {
    return {
      status: 500,
      body: { ok: false, status: 500, code: API_ERROR.providerError, message },
      contentType: 'application/json'
    }
  }
}
