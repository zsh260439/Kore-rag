/**
 * T-12 E2E 进程内 bootstrap：单次测试生命周期内装配默认模块并监听临时端口。
 * 不依赖外部常驻服务；run / 历史 / 附件登记均为进程内存（BACKEND-INTEGRATION §2/§6）。
 */
import type { Server } from 'node:http'
import { createChatModule } from '../../../apps/server/src/modules/chat/chat.module.js'
import { createHttpServer } from '../../../apps/server/src/bootstrap/http.adapter.js'

export interface E2eServer {
  server: Server
  baseUrl: string
  close: () => Promise<void>
}

/**
 * E2E 进程内 bootstrap：显式装配 fixture 来源（内存语料 + fixture 生成器，model='fixture-llm'），
 * 固定旧语义；真实 PG 路径由独立集成测试覆盖。不依赖外部常驻服务。
 */
export async function startE2eServer(): Promise<E2eServer> {
  const module = createChatModule({ source: 'fixture' })
  const server = createHttpServer(module.controller)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('E2E 测试端口未分配')
  const baseUrl = `http://127.0.0.1:${address.port}`
  return {
    server,
    baseUrl,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
  }
}

export async function postJson(baseUrl: string, path: string, body: unknown) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  const contentType = res.headers.get('content-type')
  const text = await res.text()
  const isJson = contentType?.includes('application/json') === true
  return { status: res.status, body: isJson && text ? JSON.parse(text) : text, contentType }
}

export async function getJson(baseUrl: string, path: string) {
  const res = await fetch(`${baseUrl}${path}`)
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null }
}

/** 轮询 run 终态；运行中 payload 为 null，终态后返回完整 payload。 */
export async function waitRunTerminal(baseUrl: string, runId: string, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const res = await getJson(baseUrl, `/api/runs/${runId}`)
    if (res.status === 200 && res.body.status !== 'run') return res.body as { status: string; payload: any }
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error(`run ${runId} 未在 ${timeoutMs}ms 内落定`)
}

export async function readStreamEvents(baseUrl: string, runId: string) {
  const res = await postJson(baseUrl, '/api/chat/stream', { runId })
  if (res.status !== 200) throw new Error(`流订阅失败：${res.status}`)
  const lines = String(res.body)
    .trim()
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line))
  return lines
}
