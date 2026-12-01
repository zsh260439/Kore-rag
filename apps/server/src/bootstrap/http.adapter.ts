import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createReadStream } from 'node:fs'
import { extname } from 'node:path'
import { API_ERROR, type AttachmentUploadBody, type RunUnsubscribe, type SendMessageBody } from '@kore/share-type'
import { MAX_ATTACHMENT_BYTES } from '../modules/chat/attachment-store.js'
import type { ChatController, HttpResponse } from '../modules/chat/chat.controller.js'
import type { KnowledgeController } from '../modules/knowledge/knowledge.controller.js'
import type { EvalController } from '../modules/eval/eval.controller.js'
import type { SettingsController } from '../modules/settings/settings.controller.js'
import type { RunTracker } from '../modules/runs/run-tracker.js'
import type { ChatSource } from '../modules/chat/chat.types.js'

const TERMINAL_EVENT_TYPES = new Set(['run.completed', 'run.failed', 'run.cancelled'])

const MAX_BODY_BYTES = 1024 * 1024
const DEFAULT_ALLOWED_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173']
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
}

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
const KB_DOCUMENT_UPLOAD = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents\/upload$/
const KB_TRASH = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/trash$/
const KB_SEARCH = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/search$/
const KB_DOCUMENT_ITEM = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents\/(?<documentId>[^/]+)$/
const KB_DOCUMENT_RESTORE =
  /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents\/(?<documentId>[^/]+)\/restore$/
const KB_DOCUMENT_CHUNKS =
  /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents\/(?<documentId>[^/]+)\/chunks$/
const KB_DOCUMENT_FILE =
  /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents\/(?<documentId>[^/]+)\/file$/
const KNOWLEDGE_DOCUMENT_LOCATION = /^\/api\/knowledge\/documents\/(?<documentId>[^/]+)\/location$/
const KB_INDEX_VERSIONS = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/index-versions$/
const KB_INDEX_VERSION_CURRENT =
  /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/index-versions\/(?<ivId>[^/]+)\/current$/

/**
 * HTTP 适配器：把 node:http 请求路由到控制器方法，负责请求体解析与响应序列化。
 * 控制器不感知传输协议；后续接入 Nest 平台时只替换本适配器，控制器/模块边界不变。
 * knowledge 控制器为可选装配：fixture 回退不挂载，Console 路由保持 404 旧语义。
 */
export function createHttpServer(
  controller: ChatController,
  knowledge?: KnowledgeController,
  tracker?: RunTracker,
  evalController?: EvalController,
  settingsController?: SettingsController
): Server {
  return createServer((req, res) => {
    // 本地开发跨域：前端 5173 → 后端 3101，允许预检与 JSON/幂等键头。
    const configuredOrigins = (process.env.KORE_CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
    const allowedOrigins = configuredOrigins.length > 0 ? configuredOrigins : DEFAULT_ALLOWED_ORIGINS
    const requestOrigin = req.headers.origin
    // DNS rebinding 会让恶意域名同源命中本机端口，CORS 完全不介入；
    // 因此先校验 Host，只接受回环地址。
    if (!isLoopbackHost(req.headers.host)) {
      writeError(res, 421, API_ERROR.invalidInput, 'Host 不被允许')
      return
    }
    // DELETE/PATCH 等写方法属 CORS 简单请求，不触发预检；只认白名单 Origin。
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      if (requestOrigin !== undefined && !allowedOrigins.includes(requestOrigin)) {
        writeError(res, 403, API_ERROR.invalidInput, 'Origin 不被允许')
        return
      }
    }
    if (typeof requestOrigin === 'string' && allowedOrigins.includes(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin)
      res.setHeader('Vary', 'Origin')
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Idempotency-Key')
    }
    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.end()
      return
    }
    void dispatch(controller, knowledge, tracker, evalController, settingsController, req, res).catch(() => {
      if (!res.headersSent) writeError(res, 500, API_ERROR.providerError, '内部错误')
    })
  })
}

async function dispatch(
  controller: ChatController,
  knowledge: KnowledgeController | undefined,
  tracker: RunTracker | undefined,
  evalController: EvalController | undefined,
  settingsController: SettingsController | undefined,
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  let url: URL
  try {
    url = new URL(req.url ?? '/', 'http://localhost')
  } catch {
    return writeError(res, 400, API_ERROR.invalidInput, '请求地址不合法')
  }
  const path = url.pathname
  // 文件上传走原始字节：既不吃 1MB JSON 上限，也不要求 application/json。
  const isUpload = req.method === 'POST' && KB_DOCUMENT_UPLOAD.test(path)
  const bodyLimit = isUpload ? MAX_ATTACHMENT_BYTES : MAX_BODY_BYTES
  const contentLength = Number(req.headers['content-length'] ?? 0)
  if (contentLength > bodyLimit) {
    return writeError(
      res,
      413,
      API_ERROR.payloadTooLarge,
      isUpload ? '文件超过 50MB 上限' : '请求体超过 1MB 上限'
    )
  }
  // 写接口必须是 application/json：否则跨站页面可用 text/plain 等简单请求
  // 绕过 CORS 预检，直接触发真实检索与 LLM 计费。
  if (
    !isUpload &&
    (req.method === 'POST' || req.method === 'PUT') &&
    !isJsonContentType(req.headers['content-type'])
  ) {
    return writeError(res, 415, API_ERROR.unsupportedMediaType, '写接口只接受 application/json')
  }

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
      const knowledgeRes = await dispatchKnowledge(knowledge, req, res, path, url)
      if (knowledgeRes !== undefined) return writeHttp(res, knowledgeRes)
      if (res.headersSent) return
    }

    if (evalController !== undefined) {
      const evalRes = await dispatchEval(evalController, req, path, url)
      if (evalRes !== undefined) return writeHttp(res, evalRes)
    }

    if (settingsController !== undefined) {
      const settingsRes = await dispatchSettings(settingsController, req, path, url)
      if (settingsRes !== undefined) return writeHttp(res, settingsRes)
    }

    writeError(res, 404, API_ERROR.notFound, '路由不存在')
  } catch {
    writeError(res, 500, API_ERROR.providerError, '内部错误')
  }
}

/** 设置路由：GET /api/settings?kbId= 读取；PUT /api/settings 发布。 */
async function dispatchSettings(
  settings: SettingsController,
  req: IncomingMessage,
  path: string,
  url: URL
): Promise<HttpResponse | undefined> {
  if (path !== '/api/settings') return undefined
  const kbId = url.searchParams.get('kbId') ?? undefined
  if (req.method === 'GET') return settings.read(kbId)
  if (req.method === 'PUT') {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return settings.publish(kbId, body as { values: Record<string, unknown> })
  }
  return undefined
}

async function dispatchKnowledge(
  knowledge: KnowledgeController,
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  url: URL
): Promise<HttpResponse | undefined> {
  // 路径参数在本层统一校验一次：非法 UUID 直接 400，避免落到 SQL 的 ::uuid 转换变成 500。
  const segments = path.split('/').filter(Boolean)
  if (segments[1] === 'knowledge-bases') {
    if (segments[2] !== undefined && !UUID_RE.test(segments[2])) {
      return writeBadRequest('知识库 ID 不合法')
    }
    // documents/upload 的第 5 段是动作名而不是文档 ID，不能按 UUID 校验。
    if (segments[4] !== undefined && segments[4] !== 'upload' && !UUID_RE.test(segments[4])) {
      return writeBadRequest('文档 ID 不合法')
    }
  }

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

  const uploadMatch = KB_DOCUMENT_UPLOAD.exec(path)
  if (req.method === 'POST' && uploadMatch !== null) {
    const bytes = await readRawBody(req)
    if (bytes === undefined) {
      return {
        status: 413,
        body: {
          ok: false,
          status: 413,
          code: API_ERROR.payloadTooLarge,
          message: '文件超过 50MB 上限'
        },
        contentType: 'application/json'
      }
    }
    return knowledge.uploadDocument(
      uploadMatch.groups?.kbId ?? '',
      url.searchParams.get('name'),
      bytes
    )
  }

  const trashMatch = KB_TRASH.exec(path)
  if (req.method === 'GET' && trashMatch !== null) {
    return knowledge.listTrash(trashMatch.groups?.kbId ?? '')
  }

  const searchMatch = KB_SEARCH.exec(path)
  if (req.method === 'POST' && searchMatch !== null) {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return knowledge.search(searchMatch.groups?.kbId ?? '', body as never)
  }

  const documentItemMatch = KB_DOCUMENT_ITEM.exec(path)
  if (req.method === 'DELETE' && documentItemMatch !== null) {
    return knowledge.deleteDocument(
      documentItemMatch.groups?.kbId ?? '',
      documentItemMatch.groups?.documentId ?? ''
    )
  }

  const documentLocationMatch = KNOWLEDGE_DOCUMENT_LOCATION.exec(path)
  if (req.method === 'GET' && documentLocationMatch !== null) {
    return knowledge.documentLocation(documentLocationMatch.groups?.documentId ?? '')
  }

  const documentRestoreMatch = KB_DOCUMENT_RESTORE.exec(path)
  if (req.method === 'POST' && documentRestoreMatch !== null) {
    return knowledge.restoreDocument(
      documentRestoreMatch.groups?.kbId ?? '',
      documentRestoreMatch.groups?.documentId ?? ''
    )
  }

  const documentChunksMatch = KB_DOCUMENT_CHUNKS.exec(path)
  if (req.method === 'POST' && documentChunksMatch !== null) {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return knowledge.documentChunks(
      documentChunksMatch.groups?.kbId ?? '',
      documentChunksMatch.groups?.documentId ?? '',
      body as never
    )
  }

  const documentFileMatch = KB_DOCUMENT_FILE.exec(path)
  if (req.method === 'GET' && documentFileMatch !== null) {
    const result = await knowledge.documentFile(
      documentFileMatch.groups?.kbId ?? '',
      documentFileMatch.groups?.documentId ?? ''
    )
    if (result.status !== 200) return result
    const file = result.body as { path: string; name: string }
    const download = url.searchParams.get('download') === '1'
    res.statusCode = 200
    res.setHeader('Content-Type', CONTENT_TYPE_BY_EXT[extname(file.path).toLowerCase()] ?? 'application/octet-stream')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`
    )
    res.flushHeaders()
    createReadStream(file.path).on('error', () => res.destroy()).pipe(res)
    return undefined
  }

  const indexMatch = KB_INDEX_VERSIONS.exec(path)
  if (req.method === 'POST' && indexMatch !== null) {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return knowledge.buildIndex(indexMatch.groups?.kbId ?? '', body as never)
  }

  const indexCurrentMatch = KB_INDEX_VERSION_CURRENT.exec(path)
  if (req.method === 'POST' && indexCurrentMatch !== null) {
    return knowledge.setCurrentIndexVersion(
      indexCurrentMatch.groups?.kbId ?? '',
      indexCurrentMatch.groups?.ivId ?? ''
    )
  }

  const itemMatch = KB_ITEM.exec(path)
  if (itemMatch !== null) {
    const kbId = itemMatch.groups?.kbId ?? ''
    if (req.method === 'PATCH') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return knowledge.updateKb(kbId, body as never)
    }
    if (req.method === 'DELETE') {
      return knowledge.deleteKb(kbId)
    }
  }

  return undefined
}

async function dispatchEval(
  evalController: EvalController,
  req: IncomingMessage,
  path: string,
  url: URL
): Promise<HttpResponse | undefined> {
  if (!path.startsWith('/api/eval')) return undefined
  const rest = path.slice('/api/eval'.length).replace(/^\/$/, '')
  const segments = rest.split('/').filter(Boolean)
  const method = req.method ?? 'GET'

  if (segments.length === 0) return undefined
  const [head, second, third] = segments

  if (head === 'overview' && method === 'GET' && segments.length === 1) {
    return evalController.overview()
  }
  if (head === 'activities' && method === 'GET' && segments.length === 1) {
    return evalController.activities()
  }
  if (head === 'todos' && method === 'GET' && segments.length === 1) {
    return evalController.todos()
  }
  if (head === 'report' && method === 'GET' && segments.length === 1) {
    return evalController.report(url.searchParams.get('taskId') ?? undefined)
  }
  if (head === 'cost' && method === 'GET' && segments.length === 1) {
    return evalController.cost()
  }
  if (head === 'docs' && method === 'GET' && segments.length === 1) {
    return evalController.docs()
  }

  if (head === 'metric-versions') {
    if (method === 'GET' && segments.length === 1) return evalController.metricVersions()
    if (method === 'GET' && second !== undefined) return evalController.metricVersion(second)
  }

  if (head === 'tasks') {
    if (method === 'GET' && segments.length === 1) {
      return evalController.tasks(url.searchParams.get('status') ?? undefined)
    }
    if (method === 'POST' && segments.length === 1) {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.createTask(body as never)
    }
    if (second !== undefined && method === 'GET' && third === undefined) {
      return evalController.taskDetail(second)
    }
    if (second !== undefined && method === 'DELETE' && third === undefined) {
      return evalController.deleteTask(second)
    }
    if (second !== undefined && method === 'POST' && third === 'cancel') {
      return evalController.cancelTask(second)
    }
    if (second !== undefined && method === 'POST' && third === 'resume') {
      return evalController.resumeTask(second)
    }
  }

  if (head === 'cases') {
    if (method === 'GET' && segments.length === 1) {
      return evalController.cases(url.searchParams.get('pass') ?? undefined)
    }
    if (second !== undefined && method === 'GET') return evalController.caseDetail(second)
  }

  if (head === 'config') {
    if (method === 'GET' && segments.length === 1) return evalController.config()
    if (method === 'PUT' && second === 'draft') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.saveConfig(body as never)
    }
    if (method === 'POST' && second === 'rollback') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.rollbackConfig(body as never)
    }
  }

  if (head === 'index-versions') {
    if (method === 'GET' && segments.length === 1) return evalController.indexVersions()
    if (method === 'POST' && segments.length === 1) {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.createIndexVersion(body as never)
    }
    if (second !== undefined && method === 'POST' && third === 'activate') {
      return evalController.activateIndexVersion(second)
    }
  }

  if (head === 'prompts') {
    if (method === 'GET' && segments.length === 1) return evalController.prompts()
    if (second !== undefined && method === 'PUT') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.savePrompt(second, body as never)
    }
    if (second !== undefined && method === 'POST' && third === 'rollback') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.rollbackPrompt(second, body as never)
    }
  }

  if (head === 'datasets') {
    if (method === 'GET' && segments.length === 1) return evalController.datasets()
    if (method === 'POST' && second === 'import') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.importCases(body as never)
    }
  }

  if (head === 'prices') {
    if (method === 'GET' && segments.length === 1) return evalController.prices()
    if (method === 'POST' && second === 'sync') return evalController.syncPrices()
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

/** 写接口只认 JSON（允许带 charset 参数），其余一律 415。 */
function isJsonContentType(header: string | undefined): boolean {
  return header?.split(';')[0].trim().toLowerCase() === 'application/json'
}

/** 只接受回环 Host，挡住 DNS rebinding 把恶意域名解析到 127.0.0.1 的同源路径。 */
function isLoopbackHost(header: string | undefined): boolean {
  if (header === undefined) return false
  // URL 解析能正确剥掉端口并保留 IPv6 的方括号形式，避免 split(':') 把 `[::1]` 切成 `[`。
  let host: string
  try {
    host = new URL(`http://${header}`).hostname.toLowerCase()
  } catch {
    return false
  }
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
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
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined
    return parsed as Record<string, unknown>
  } catch {
    return undefined
  }
}

/** 上传专用：原始字节，不走 JSON 解析；超过 50MB 返回 undefined 由调用方映射 413。 */
async function readRawBody(req: IncomingMessage): Promise<Buffer | undefined> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = chunk as Buffer
    size += buffer.length
    if (size > MAX_ATTACHMENT_BYTES) return undefined
    chunks.push(buffer)
  }
  return Buffer.concat(chunks)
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
