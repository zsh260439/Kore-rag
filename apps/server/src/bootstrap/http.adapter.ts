/**
 * HTTP 适配器：把 node:http 请求路由到控制器方法，负责 CORS/Host 校验与装配。
 * 具体路由分发见 `http/dispatch.ts` 与各域 `*.dispatch.ts`；控制器不感知传输协议。
 * knowledge 控制器为可选装配：fixture 回退不挂载，Console 路由保持 404 旧语义。
 */
import { createServer, type Server } from 'node:http'
import { API_ERROR } from '@kore/share-type'
import type { ChatController } from '../modules/chat/chat.controller.js'
import type { KnowledgeController } from '../modules/knowledge/knowledge.controller.js'
import type { EvalController } from '../modules/eval/eval.controller.js'
import type { SettingsController } from '../modules/settings/settings.controller.js'
import type { RunTracker } from '../modules/runs/run-tracker.js'
import { DEFAULT_ALLOWED_ORIGINS } from './http/constants.js'
import { dispatch } from './http/dispatch.js'
import { isLoopbackHost, writeError } from './http/io.js'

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
