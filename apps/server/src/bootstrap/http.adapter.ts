import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { API_ERROR, type AttachmentUploadBody, type RunUnsubscribe, type SendMessageBody } from '@kore/share-type'
import type { ChatController, HttpResponse } from '../modules/chat/chat.controller.js'
import type { KnowledgeController } from '../modules/knowledge/knowledge.controller.js'
import type { RunTracker } from '../modules/runs/run-tracker.js'
import type { ChatSource } from '../modules/chat/chat.types.js'

const TERMINAL_EVENT_TYPES = new Set(['run.completed', 'run.failed', 'run.cancelled'])

const MAX_BODY_BYTES = 1024 * 1024

const CONVERSATIONS_PATH = '/api/conversations'
const CONVERSATION_MESSAGES = /^\/api\/conversations\/(?<conversationId>[^/]+)\/messages$/
const STREAM_PATH = '/api/chat/stream'
const ATTACHMENTS_PATH = '/api/chat/attachments'
const RUNS_PATH = '/api/runs'
const RUN_CANCEL = /^\/api\/runs\/(?<runId>[^/]+)\/cancel$/
const RUN_GET = /^\/api\/runs\/(?<runId>[^/]+)$/

const CONSOLE_STATS_PATH = '/api/console/stats'
const KB_LIST_PATH = '/api/knowledge-bases'
const KB_ITEM = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)$/
const KB_STATS = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/stats$/
const KB_DOCUMENTS = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents$/
const KB_INDEX_VERSIONS = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/index-versions$/

/**
 * HTTP 适配器：把 node:http 请求路由到控制器方法，负责请求体解析与响应序列化。
 * 控制器不感知传输协议；后续接入 Nest 平台时只替换本适配器，控制器/模块边界不变。
 * knowledge 控制器为可选装配：fixture 回退不挂载，Console 路由保持 404 旧语义。
 */
export function createHttpServer(
  controller: ChatController,
  knowledge?: KnowledgeController,
  tracker?: RunTracker
): Server {
  return createServer((req, res) => {
    // 本地开发跨域：前端 5173 → 后端 3101，允许预检与 JSON/幂等键头。
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Idempotency-Key')
    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.end()
      return
    }
    void dispatch(controller, knowledge, tracker, req, res)
  })
}

async function dispatch(
  controller: ChatController,
  knowledge: KnowledgeController | undefined,
  tracker: RunTracker | undefined,
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const path = url.pathname

  try {
    if (req.method === 'POST' && CONVERSATION_MESSAGES.test(path)) {
      const conversationId = CONVERSATION_MESSAGES.exec(path)?.groups?.conversationId ?? ''
      const body = await readBody(req)
      if (body === undefined) return writeError(res, 400, API_ERROR.invalidInput, '请求体不是合法 JSON')
      const idempotencyKey = req.headers['idempotency-key']
      const source = readSource(req)
      const httpRes = await controller.sendMessage(
        conversationId,
        body as unknown as SendMessageBody,
        typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
        source
      )
      return writeHttp(res, httpRes)
    }

    if (req.method === 'POST' && path === STREAM_PATH) {
      const body = await readBody(req)
      if (body === undefined) return writeError(res, 400, API_ERROR.invalidInput, '请求体不是合法 JSON')
      const runId = String(body.runId ?? '')
      // 存活 run：先回放内存缓冲，再订阅后续 live 事件；历史持久化 run 回退控制器一次性回放。
      if (tracker !== undefined && tracker.attach(runId) !== undefined) {
        return streamLive(res, runId, tracker)
      }
      const httpRes = await controller.openStream(runId)
      return writeHttp(res, httpRes)
    }

    if (req.method === 'POST' && RUN_CANCEL.test(path)) {
      const runId = RUN_CANCEL.exec(path)?.groups?.runId ?? ''
      const body = await readBody(req)
      const httpRes = controller.cancelRun(runId, body ?? {})
      return writeHttp(res, httpRes)
    }

    if (req.method === 'GET' && path === CONVERSATIONS_PATH) {
      return writeHttp(res, await controller.listConversations())
    }

    if (req.method === 'GET' && CONVERSATION_MESSAGES.test(path)) {
      const conversationId = CONVERSATION_MESSAGES.exec(path)?.groups?.conversationId ?? ''
      return writeHttp(res, await controller.listConversationMessages(conversationId))
    }

    if (req.method === 'GET' && path === RUNS_PATH) {
      return writeHttp(res, await controller.listRuns())
    }

    if (req.method === 'POST' && path === ATTACHMENTS_PATH) {
      const body = await readBody(req)
      if (body === undefined) return writeError(res, 400, API_ERROR.invalidInput, '请求体不是合法 JSON')
      const httpRes = controller.uploadAttachment(body as unknown as AttachmentUploadBody)
      return writeHttp(res, httpRes)
    }

    if (req.method === 'GET' && RUN_GET.test(path)) {
      const runId = RUN_GET.exec(path)?.groups?.runId ?? ''
      return writeHttp(res, await controller.getRun(runId))
    }

    if (knowledge !== undefined) {
      const knowledgeRes = await dispatchKnowledge(knowledge, req, path)
      if (knowledgeRes !== undefined) return writeHttp(res, knowledgeRes)
    }

    writeError(res, 404, API_ERROR.notFound, '路由不存在')
  } catch {
    writeError(res, 500, API_ERROR.providerError, '内部错误')
  }
}

async function dispatchKnowledge(
  knowledge: KnowledgeController,
  req: IncomingMessage,
  path: string
): Promise<HttpResponse | undefined> {
  if (req.method === 'GET' && path === CONSOLE_STATS_PATH) {
    return knowledge.consoleStats()
  }

  if (req.method === 'GET' && path === KB_LIST_PATH) {
    return knowledge.listKbs()
  }

  if (req.method === 'POST' && path === KB_LIST_PATH) {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return knowledge.createKb(body as never)
  }

  const statsMatch = KB_STATS.exec(path)
  if (req.method === 'GET' && statsMatch !== null) {
    return knowledge.kbStats(statsMatch.groups?.kbId ?? '')
  }

  const documentsMatch = KB_DOCUMENTS.exec(path)
  if (req.method === 'GET' && documentsMatch !== null) {
    return knowledge.listDocuments(documentsMatch.groups?.kbId ?? '')
  }
  if (req.method === 'POST' && documentsMatch !== null) {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return knowledge.uploadDocument(documentsMatch.groups?.kbId ?? '', body as never)
  }

  const indexMatch = KB_INDEX_VERSIONS.exec(path)
  if (req.method === 'POST' && indexMatch !== null) {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return knowledge.buildIndex(indexMatch.groups?.kbId ?? '', body as never)
  }

  const itemMatch = KB_ITEM.exec(path)
  if (itemMatch !== null) {
    const kbId = itemMatch.groups?.kbId ?? ''
    if (req.method === 'PATCH') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return knowledge.renameKb(kbId, body as never)
    }
    if (req.method === 'DELETE') {
      return knowledge.deleteKb(kbId)
    }
  }

  return undefined
}

function writeBadRequest(message: string): HttpResponse {
  return {
    status: 400,
    body: { ok: false, status: 400, code: API_ERROR.invalidInput, message },
    contentType: 'application/json'
  }
}

/** 解析 `?source=fixture|real`；缺省或非法值返回 undefined，由控制器按装配默认来源处理。 */
function readSource(req: IncomingMessage): ChatSource | undefined {
  const raw = new URL(req.url ?? '/', 'http://localhost').searchParams.get('source')
  return raw === 'fixture' || raw === 'real' ? raw : undefined
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown> | undefined> {
  const chunks: Buffer[] = []
  let size = 0

  for await (const chunk of req) {
    const buffer = chunk as Buffer
    size += buffer.length
    if (size > MAX_BODY_BYTES) return undefined
    chunks.push(buffer)
  }

  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>
  } catch {
    return undefined
  }
}

/**
 * 长连接 NDJSON 推送：先 listEvents 回放缓冲，再 subscribe 逐条 flush live 事件；
 * 终态事件到达后结束响应；客户端断连即解绑。历史/未知 run 不在此路径，回退控制器回放。
 */
function streamLive(res: ServerResponse, runId: string, tracker: RunTracker): void {
  const backlog = tracker.listEvents(runId)
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders?.()

  let finished = false
  let off: RunUnsubscribe | undefined

  const finish = (): void => {
    if (finished) return
    finished = true
    off?.()
    if (!res.writableEnded) res.end()
  }

  const writeEvent = (raw: unknown): void => {
    if (finished) return
    const event = raw as { type: string }
    res.write(`${JSON.stringify(raw)}\n`)
    if (TERMINAL_EVENT_TYPES.has(event.type)) finish()
  }

  for (const event of backlog) writeEvent(event)
  if (!finished) off = tracker.subscribe(runId, writeEvent)

  res.on('close', finish)
  res.on('aborted', finish)
}

function writeHttp(res: ServerResponse, httpRes: HttpResponse): void {
  res.statusCode = httpRes.status
  res.setHeader('Content-Type', httpRes.contentType)
  res.end(httpRes.contentType === 'application/x-ndjson' ? String(httpRes.body) : JSON.stringify(httpRes.body))
}

function writeError(res: ServerResponse, status: number, code: string, message: string): void {
  writeHttp(res, { status, body: { ok: false, status, code, message }, contentType: 'application/json' })
}
