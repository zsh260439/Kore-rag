import { afterEach, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import { createHttpServer } from '../src/bootstrap/http.adapter.js'
import type { ChatController } from '../src/modules/chat/chat.controller.js'
import type { RunTracker } from '../src/modules/runs/run-tracker.js'

function envelope(seq: number, type: string, data: Record<string, unknown>) {
  return { v: 1, runId: 'run-live', seq, type, occurredAt: '2026-11-24T00:00:00.000Z', data }
}

function makeTracker(backlog: unknown[], liveListeners: Set<(event: unknown) => void>): RunTracker {
  const fake = {
    attach: (runId: string) => (runId === 'run-live' ? { status: 'run' } : undefined),
    listEvents: () => [...backlog],
    subscribe: (_runId: string, listener: (event: unknown) => void) => {
      liveListeners.add(listener)
      return () => liveListeners.delete(listener)
    }
  }
  return fake as unknown as RunTracker
}

function fallbackController(body: string): ChatController {
  return {
    openStream: async () => ({ status: 200, body, contentType: 'application/x-ndjson' })
  } as unknown as ChatController
}

function listen(server: Server): number {
  server.listen(0)
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('测试端口未分配')
  return address.port
}

describe('STREAM-LIVE-001 长连接 NDJSON 推送', () => {
  let server: Server | null = null

  afterEach(() => {
    server?.close()
    server = null
  })

  it('存活 run：先回放 backlog，再逐条 flush live 事件，终态结束响应', async () => {
    const backlog = [envelope(1, 'run.accepted', {}), envelope(2, 'answer.delta', { text: '首段' })]
    const listeners = new Set<(event: unknown) => void>()
    server = createHttpServer(fallbackController('FALLBACK\n'), undefined, makeTracker(backlog, listeners))
    const port = listen(server)

    const res = await fetch(`http://127.0.0.1:${port}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId: 'run-live' })
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('application/x-ndjson')

    const reader = res.body!.getReader()
    const decoder = new TextDecoder()
    const received: string[] = []
    let buffer = ''

    async function readLines(min: number): Promise<void> {
      while (received.length < min) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let idx: number
        while ((idx = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, idx).trim()
          buffer = buffer.slice(idx + 1)
          if (line) received.push(line)
        }
      }
    }

    await readLines(2)
    expect(received.map((line) => JSON.parse(line).type)).toEqual(['run.accepted', 'answer.delta'])

    listeners.forEach((listener) => listener(envelope(3, 'answer.delta', { text: '次段' })))
    await readLines(3)
    expect(JSON.parse(received[2]).data).toEqual({ text: '次段' })

    listeners.forEach((listener) => listener(envelope(4, 'run.completed', { status: 'ok' })))
    await readLines(4)
    expect(JSON.parse(received.at(-1)!).type).toBe('run.completed')

    const { done } = await reader.read()
    expect(done).toBe(true)
  })

  it('未知 run 回退控制器一次性回放，不挂 live 订阅', async () => {
    const listeners = new Set<(event: unknown) => void>()
    server = createHttpServer(fallbackController('FALLBACK\n'), undefined, makeTracker([], listeners))
    const port = listen(server)

    const res = await fetch(`http://127.0.0.1:${port}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId: 'run-missing' })
    })
    const text = await res.text()
    expect(res.status).toBe(200)
    expect(text).toBe('FALLBACK\n')
    expect(listeners.size).toBe(0)
  })

  it('客户端断连即解绑订阅，不留残留监听器', async () => {
    const listeners = new Set<(event: unknown) => void>()
    server = createHttpServer(fallbackController('FALLBACK\n'), undefined, makeTracker([envelope(1, 'run.accepted', {})], listeners))
    const port = listen(server)

    const res = await fetch(`http://127.0.0.1:${port}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId: 'run-live' })
    })
    const reader = res.body!.getReader()
    await reader.read()
    await reader.cancel()
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(listeners.size).toBe(0)
  })
})
