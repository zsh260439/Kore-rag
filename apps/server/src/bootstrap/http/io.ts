/** 传输层读写工具：请求体解析、响应序列化、SSE 推送与 Host/CORS 判定。 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { API_ERROR, type RunUnsubscribe } from '@kore/share-type'
import { MAX_ATTACHMENT_BYTES } from '../../modules/chat/attachment-store.js'
import type { HttpResponse } from '../../modules/chat/chat.controller.js'
import type { RunTracker } from '../../modules/runs/run-tracker.js'
import type { ChatSource } from '../../modules/chat/chat.types.js'
import { MAX_BODY_BYTES, TERMINAL_EVENT_TYPES } from './constants.js'

export function writeBadRequest(message: string): HttpResponse {
  return {
    status: 400,
    body: { ok: false, status: 400, code: API_ERROR.invalidInput, message },
    contentType: 'application/json'
  }
}

/** 解析 `?source=fixture|real`；缺省或非法值返回 undefined，由控制器按装配默认来源处理。 */
export function readSource(req: IncomingMessage): ChatSource | undefined {
  const raw = new URL(req.url ?? '/', 'http://localhost').searchParams.get('source')
  return raw === 'fixture' || raw === 'real' ? raw : undefined
}

/** 写接口只认 JSON（允许带 charset 参数），其余一律 415。 */
export function isJsonContentType(header: string | undefined): boolean {
  return header?.split(';')[0].trim().toLowerCase() === 'application/json'
}

/** 只接受回环 Host，挡住 DNS rebinding 把恶意域名解析到 127.0.0.1 的同源路径。 */
export function isLoopbackHost(header: string | undefined): boolean {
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

export async function readBody(req: IncomingMessage): Promise<Record<string, unknown> | undefined> {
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
export async function readRawBody(req: IncomingMessage): Promise<Buffer | undefined> {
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
export function streamLive(res: ServerResponse, runId: string, tracker: RunTracker): void {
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

export function writeHttp(res: ServerResponse, httpRes: HttpResponse): void {
  res.statusCode = httpRes.status
  res.setHeader('Content-Type', httpRes.contentType)
  res.end(httpRes.contentType === 'application/x-ndjson' ? String(httpRes.body) : JSON.stringify(httpRes.body))
}

export function writeError(res: ServerResponse, status: number, code: string, message: string): void {
  writeHttp(res, { status, body: { ok: false, status, code, message }, contentType: 'application/json' })
}
