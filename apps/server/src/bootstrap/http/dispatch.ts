/** 主路由：先处理 chat/runs，再依次委托 knowledge / eval / settings 域分发。 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  API_ERROR,
  type AttachmentUploadBody,
  type SendMessageBody
} from '@kore/share-type'
import { MAX_ATTACHMENT_BYTES } from '../../modules/chat/attachment-store.js'
import type { ChatController } from '../../modules/chat/chat.controller.js'
import type { KnowledgeController } from '../../modules/knowledge/knowledge.controller.js'
import type { EvalController } from '../../modules/eval/eval.controller.js'
import type { SettingsController } from '../../modules/settings/settings.controller.js'
import type { RunTracker } from '../../modules/runs/run-tracker.js'
import {
  ATTACHMENTS_PATH,
  CONVERSATIONS_PATH,
  CONVERSATION_MESSAGES,
  KB_DOCUMENT_UPLOAD,
  MAX_BODY_BYTES,
  RUNS_PATH,
  RUN_CANCEL,
  RUN_GET,
  STREAM_PATH
} from './constants.js'
import {
  isJsonContentType,
  readBody,
  readSource,
  streamLive,
  writeError,
  writeHttp
} from './io.js'
import { dispatchEval } from './eval.dispatch.js'
import { dispatchKnowledge } from './knowledge.dispatch.js'
import { dispatchSettings } from './settings.dispatch.js'

export async function dispatch(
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
