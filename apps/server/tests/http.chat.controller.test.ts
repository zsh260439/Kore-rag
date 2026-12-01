import type { AnswerGenerator } from '../src/modules/runs/rag-run-executor.js'
import type { RunSnapshot } from '@kore/share-type'
import { describe, expect, it } from 'vitest'
import { createChatModule, resolveIndexVersionsForKbs } from '../src/modules/chat/chat.module.js'
import { CORPUS } from './fixtures/corpus.js'
import { createGenerator } from './fixtures/generator.js'
import type { SendMessageBody } from '@kore/share-type'

function body(overrides: Partial<SendMessageBody> = {}): SendMessageBody {
  return {
    clientMessageId: 'msg-1',
    query: '冷链药品运输温度要求',
    kbIds: ['kb-1'],
    documentIds: [],
    attachments: [],
    clientConfigVersion: 12,
    ...overrides
  }
}

function createHarness(generator: AnswerGenerator) {
  return createChatModule({ corpus: CORPUS, generator })
}

describe('T-13 消息受理（controller）', () => {
  it('指定 kbIds 时按这些库解析索引版本，不能沿用装配级默认版本', async () => {
    const calls: Array<{ sql: string; values: unknown[] }> = []
    const pool = {
      async query(sql: string, values: unknown[]) {
        calls.push({ sql, values })
        return {
          rows: [
            { current_index_version_id: 'iv-a' },
            { current_index_version_id: null }
          ]
        }
      }
    }

    const versions = await resolveIndexVersionsForKbs(pool, 'kore', ['kb-a', 'kb-b'])

    // 没有 current 指针的库被跳过，不能返回 null 让上层拿去过滤
    expect(versions).toEqual(['iv-a'])
    expect(calls[0].values).toEqual([['kb-a', 'kb-b']])
    expect(calls[0].sql).toContain('current_index_version_id')
  })

  it('合法 RAG 消息返回 201 并回显快照，run 注册后终态 ok', async () => {
    const mod = createHarness(createGenerator(['按规范，冷链药品运输温度应保持在 2-8 摄氏度[1]。']))

    const res = await mod.controller.sendMessage('conv-1', body())

    expect(res.status).toBe(201)
    const snapshot = (res.body as { snapshot: RunSnapshot }).snapshot
    expect(snapshot.query).toBe('冷链药品运输温度要求')
    expect(snapshot.mode).toBe('rag')
    expect(snapshot.think).toBe(false)

    await mod.tracker.waitFor(snapshot.runId)
    const run = mod.tracker.attach(snapshot.runId)
    expect(run?.status).toBe('ok')
    expect(run?.payload?.trace.ans).toContain('2-8')
  })

  it('活跃会话第二次发送返回 202 排队快照：wait / position=1 / processKind=dots', async () => {
    let releaseFirst: () => void = () => undefined
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const heldGenerator: AnswerGenerator = {
      async generate(input) {
        await firstGate
        input.onDelta('已回答[1]。')
        return {
          text: '已回答[1]。',
          model: 'fixture-llm',
          usage: { input: 10, output: 1, total: 11, source: 'provider' },
          ttftMs: 10,
          chunks: 1,
          genMs: 20,
          aborted: false
        }
      }
    }
    const mod = createHarness(heldGenerator)

    const first = await mod.controller.sendMessage('conv-1', body({ clientMessageId: 'msg-1' }))
    expect(first.status).toBe(201)

    const second = await mod.controller.sendMessage('conv-1', body({ clientMessageId: 'msg-2' }))
    expect(second.status).toBe(202)
    expect(second.body).toMatchObject({
      conversationId: 'conv-1',
      status: 'wait',
      position: 1,
      mode: 'rag',
      think: false,
      processKind: 'dots'
    })

    releaseFirst()
  })

  it('agentic + think=false 返回 400 INVALID_RUN_OPTIONS，且不注册 run', async () => {
    const mod = createHarness(createGenerator(['不会执行']))

    const res = await mod.controller.sendMessage('conv-1', body({ mode: 'agentic', think: false }))

    expect(res.status).toBe(400)
    expect((res.body as { code: string }).code).toBe('INVALID_RUN_OPTIONS')
    expect(mod.tracker.list()).toEqual([])
  })

  it('空 query 返回 400 INVALID_INPUT', async () => {
    const mod = createHarness(createGenerator(['不会执行']))

    const res = await mod.controller.sendMessage('conv-1', body({ query: '   ' }))

    expect(res.status).toBe(400)
    expect((res.body as { code: string }).code).toBe('INVALID_INPUT')
  })
})

describe('T-13 流、停止与查询（controller）', () => {
  it('订阅未知 runId 返回 404 RUN_NOT_FOUND', async () => {
    const mod = createHarness(createGenerator(['回答[1]。']))

    const res = await mod.controller.openStream('run-missing')

    expect(res.status).toBe(404)
    expect((res.body as { code: string }).code).toBe('RUN_NOT_FOUND')
  })

  it('流订阅已终态 run：NDJSON 行可解析，首事件 run.accepted，末事件为终态且 runId 一致', async () => {
    const mod = createHarness(createGenerator(['按规范保持 2-8 摄氏度[1]。']))
    const sent = await mod.controller.sendMessage('conv-1', body())
    const runId = (sent.body as { snapshot: RunSnapshot }).snapshot.runId
    await mod.tracker.waitFor(runId)

    const stream = await mod.controller.openStream(runId)

    expect(stream.status).toBe(200)
    const lines = String(stream.body).trim().split('\n').map((line) => JSON.parse(line))
    expect(lines[0].type).toBe('run.accepted')
    expect(['run.completed', 'run.failed', 'run.cancelled']).toContain(lines.at(-1)?.type)
    expect(lines.every((line) => line.runId === runId)).toBe(true)
  })

  it('取消未知 run 返回 404；取消活跃 run 返回 200，终态 stopped 且末事件 run.cancelled', async () => {
    let releaseFirst: () => void = () => undefined
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const heldGenerator: AnswerGenerator = {
      async generate(input) {
        await firstGate
        input.onDelta('第一段。')
        return {
          text: '第一段。',
          model: 'fixture-llm',
          usage: { input: 10, output: 1, total: 11, source: 'provider' },
          ttftMs: 10,
          chunks: 1,
          genMs: 20,
          aborted: false
        }
      }
    }
    const mod = createHarness(heldGenerator)

    const missing = await mod.controller.cancelRun('run-missing', {})
    expect(missing.status).toBe(404)

    const sent = await mod.controller.sendMessage('conv-1', body())
    const runId = (sent.body as { snapshot: RunSnapshot }).snapshot.runId

    const cancel = await mod.controller.cancelRun(runId, {})
    expect(cancel.status).toBe(200)

    releaseFirst()
    await mod.tracker.waitFor(runId)
    const run = mod.tracker.attach(runId)
    expect(run?.status).toBe('stopped')
    expect(run?.events.at(-1)?.type).toBe('run.cancelled')
  })

  it('GET 未知 run 返回 404；GET 已终态 run 返回 trace payload', async () => {
    const mod = createHarness(createGenerator(['按规范保持 2-8 摄氏度[1]。']))

    const missing = await mod.controller.getRun('run-missing')
    expect(missing.status).toBe(404)

    const sent = await mod.controller.sendMessage('conv-1', body())
    const runId = (sent.body as { snapshot: RunSnapshot }).snapshot.runId
    await mod.tracker.waitFor(runId)

    const found = await mod.controller.getRun(runId)
    expect(found.status).toBe(200)
    expect((found.body as { payload: { trace: { status: string } } }).payload.trace.status).toBe('ok')
  })
})
