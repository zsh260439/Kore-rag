import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { API_ERROR, type AttachmentUploadBody, type SendMessageBody } from '@kore/share-type'
import type { ChatController, HttpResponse } from '../modules/chat/chat.controller.js'
import type { ChatSource } from '../modules/chat/chat.types.js'

const MAX_BODY_BYTES = 1024 * 1024

const CONVERSATIONS_PATH = '/api/conversations'
const CONVERSATION_MESSAGES = /^\/api\/conversations\/(?<conversationId>[^/]+)\/messages$/
const STREAM_PATH = '/api/chat/stream'
const ATTACHMENTS_PATH = '/api/chat/attachments'
const RUNS_PATH = '/api/runs'
const RUN_CANCEL = /^\/api\/runs\/(?<runId>[^/]+)\/cancel$/
const RUN_GET = /^\/api\/runs\/(?<runId>[^/]+)$/

/**
 * HTTP 适配器：把 node:http 请求路由到控制器方法，负责请求体解析与响应序列化。
 * 控制器不感知传输协议；后续接入 Nest 平台时只替换本适配器，控制器/模块边界不变。
 */
export function createHttpServer(controller: ChatController): Server {
  return createServer((req, res) => {
    // 本地开发跨域：前端 5173 → 后端 3101，允许预检与 JSON/幂等键头。
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Idempotency-Key')
    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.end()
      return
    }
    void dispatch(controller, req, res)
  })
}

async function dispatch(controller: ChatController, req: IncomingMessage, res: ServerResponse): Promise<void> {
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
      const httpRes = await controller.openStream(String(body.runId ?? ''))
      return writeHttp(res, httpRes)
    }

    if (req.method === 'POST' && RUN_CANCEL.test(path)) {
      const runId = RUN_CANCEL.exec(path)?.groups?.runId ?? ''
      const body = await readBody(req)
      const httpRes = controller.cancelRun(runId, body ?? {})
      return writeHttp(res, httpRes)
    }

    if (req.method === 'GET' && path === CONVERSATIONS_PATH) {
      return writeHttp(res, controller.listConversations())
    }

    if (req.method === 'GET' && CONVERSATION_MESSAGES.test(path)) {
      const conversationId = CONVERSATION_MESSAGES.exec(path)?.groups?.conversationId ?? ''
      return writeHttp(res, controller.listConversationMessages(conversationId))
    }

    if (req.method === 'GET' && path === RUNS_PATH) {
      return writeHttp(res, controller.listRuns())
    }

    if (req.method === 'POST' && path === ATTACHMENTS_PATH) {
      const body = await readBody(req)
      if (body === undefined) return writeError(res, 400, API_ERROR.invalidInput, '请求体不是合法 JSON')
      const httpRes = controller.uploadAttachment(body as unknown as AttachmentUploadBody)
      return writeHttp(res, httpRes)
    }

    if (req.method === 'GET' && RUN_GET.test(path)) {
      const runId = RUN_GET.exec(path)?.groups?.runId ?? ''
      return writeHttp(res, controller.getRun(runId))
    }

    writeError(res, 404, API_ERROR.notFound, '路由不存在')
  } catch {
    writeError(res, 500, API_ERROR.providerError, '内部错误')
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

function writeHttp(res: ServerResponse, httpRes: HttpResponse): void {
  res.statusCode = httpRes.status
  res.setHeader('Content-Type', httpRes.contentType)
  res.end(httpRes.contentType === 'application/x-ndjson' ? String(httpRes.body) : JSON.stringify(httpRes.body))
}

function writeError(res: ServerResponse, status: number, code: string, message: string): void {
  writeHttp(res, { status, body: { ok: false, status, code, message }, contentType: 'application/json' })
}
