import { describe, expect, it } from 'vitest'
import { ref, type Ref } from 'vue'
import type { ExecutionMode } from '@kore/share-type'
import { useThread, type ThreadOptions } from './use-thread'
import type { ChatTransport, RunEventEnvelope, TransportResponse } from '../api/chat-transport'

function makeEvent(seq: number, type: string, data: Record<string, unknown>): RunEventEnvelope {
  return { v: 1, runId: 'run-1', seq, type, occurredAt: '2026-11-23T00:00:00.000Z', data }
}

interface FakeTransport {
  transport: ChatTransport
  createCalls: Array<{ conversationId: string; body: Record<string, unknown> }>
  cancelCalls: Array<{ runId: string; reason?: string }>
  setCreateResponse: (response: TransportResponse) => void
  setEvents: (events: RunEventEnvelope[]) => void
}

function createFakeTransport(): FakeTransport {
  const createCalls: FakeTransport['createCalls'] = []
  const cancelCalls: FakeTransport['cancelCalls'] = []
  let createResponse: TransportResponse = { status: 201, body: { ok: true, snapshot: { runId: 'run-1' } } }
  let events: RunEventEnvelope[] = []

  const transport: ChatTransport = {
    async createMessage(conversationId, body) {
      createCalls.push({ conversationId, body: body as unknown as Record<string, unknown> })
      return createResponse
    },
    async openStream(runId, onEvent) {
      void runId
      for (const event of events) onEvent(event)
      return { status: 200, body: { events }, events, close: () => undefined, done: Promise.resolve() }
    },
    async cancel(runId, reason) {
      cancelCalls.push({ runId, reason })
      return { status: 200, body: { ok: true, runId, cancelled: true } }
    }
  }

  return {
    transport,
    createCalls,
    cancelCalls,
    setCreateResponse: (response) => {
      createResponse = response
    },
    setEvents: (next) => {
      events = next
    }
  }
}

function createThread(fake: FakeTransport, runOptions?: { mode?: Ref<ExecutionMode>; think?: Ref<boolean> }) {
  let n = 0
  const options: ThreadOptions = {
    now: () => '09:20',
    nextId: () => `t-${(n += 1)}`,
    transport: fake.transport,
    mode: runOptions?.mode,
    think: runOptions?.think
  }
  return useThread(options)
}

describe('THREAD-001 发送守卫与受理请求体', () => {
  it('空输入与纯空白不发送，也不产生消息', () => {
    const fake = createFakeTransport()
    const thread = createThread(fake)

    thread.send('conv-1', '   ')

    expect(thread.messages.value).toHaveLength(0)
    expect(thread.canSend.value).toBe(false)
    expect(fake.createCalls).toHaveLength(0)
  })

  it('受理请求带 conversationId、rag/think 默认开启与裁剪后的 query', async () => {
    const fake = createFakeTransport()
    const thread = createThread(fake)

    await thread.send('conv-1', '  偏差记录要留哪些字段？  ')

    const body = fake.createCalls[0].body
    expect(fake.createCalls[0].conversationId).toBe('conv-1')
    expect(body.query).toBe('偏差记录要留哪些字段？')
    expect(body.mode).toBe('rag')
    expect(body.think).toBe(true)
    expect(body.web).toBe(false)
    expect(body.kbIds).toEqual([])
    expect(body.documentIds).toEqual([])
    expect(typeof body.clientMessageId).toBe('string')
  })

  it('受理体取发送瞬间的 mode/think 快照；冻结期 mode 恒 rag，不发送 agentic', async () => {
    const fake = createFakeTransport()
    fake.setEvents([makeEvent(1, 'run.completed', { status: 'ok' })])
    const mode = ref<ExecutionMode>('rag')
    const think = ref(false)
    const thread = createThread(fake, { mode, think })

    await thread.send('conv-1', '问题')

    const body = fake.createCalls[0].body
    expect(body.mode).toBe('rag')
    expect(body.think).toBe(false)

    think.value = true
    await thread.send('conv-1', '第二个问题')

    expect(fake.createCalls[1].body.think).toBe(true)
    expect(fake.createCalls[1].body.mode).toBe('rag')
  })

  it('生成中再次发送被忽略，不重复入队', async () => {
    const fake = createFakeTransport()
    const thread = createThread(fake)

    thread.send('conv-1', '第一个问题')
    thread.send('conv-1', '第二个问题')
    await thread.send('conv-1', '第三个问题')

    expect(fake.createCalls).toHaveLength(1)
    expect(thread.messages.value).toHaveLength(2)
    expect(thread.draft.value).toBe('')
  })
})

describe('THREAD-002 事件流消费', () => {
  it('answer.delta 累加正文并标记已出答案，completed 落 ok 终态', async () => {
    const fake = createFakeTransport()
    fake.setEvents([
      makeEvent(1, 'answer.delta', { text: '偏差记录' }),
      makeEvent(2, 'answer.delta', { text: '需要保留编号与结论。' }),
      makeEvent(3, 'run.completed', { status: 'ok' })
    ])
    const thread = createThread(fake)

    await thread.send('conv-1', '偏差记录要留哪些字段？')

    const assistant = thread.messages.value[1]
    expect(assistant.runId).toBe('run-1')
    expect(assistant.text).toBe('偏差记录需要保留编号与结论。')
    expect(assistant.process?.hasAnswerDelta).toBe(true)
    expect(assistant.status).toBe('ok')
  })

  it('逐 delta 回调：终态到达前正文已逐步累加渲染', async () => {
    let emit: (event: RunEventEnvelope) => void = () => undefined
    let resolveDone: () => void = () => undefined
    const transport: ChatTransport = {
      async createMessage() {
        return { status: 201, body: { ok: true, snapshot: { runId: 'run-1' } } }
      },
      async openStream(_runId, onEvent) {
        emit = onEvent
        return {
          status: 200,
          body: null,
          events: [],
          close: () => undefined,
          done: new Promise<void>((resolve) => { resolveDone = resolve })
        }
      },
      async cancel() {
        return { status: 200, body: { ok: true } }
      }
    }
    let n = 0
    const thread = useThread({ now: () => '09:20', nextId: () => `t-${(n += 1)}`, transport })

    const pending = thread.send('conv-1', '问题')
    await Promise.resolve()
    emit(makeEvent(1, 'answer.delta', { text: '第一段。' }))
    expect(thread.messages.value[1].text).toBe('第一段。')
    emit(makeEvent(2, 'answer.delta', { text: '第二段。' }))
    expect(thread.messages.value[1].text).toBe('第一段。第二段。')
    emit(makeEvent(3, 'run.completed', { status: 'ok' }))
    resolveDone()
    await pending
    expect(thread.messages.value[1].status).toBe('ok')
  })

  it('process.narrative 只写入过程文案，过程 kind 不从事件反推', async () => {
    const fake = createFakeTransport()
    fake.setEvents([
      makeEvent(1, 'process.narrative', { narrativeId: 'narrative-run-1-1', text: '正在比对证据条目…', facts: {} }),
      makeEvent(2, 'run.completed', { status: 'ok' })
    ])
    const thread = createThread(fake)

    await thread.send('conv-1', '问题')

    expect(thread.messages.value[1].process).toMatchObject({ kind: 'dots', narrative: '正在比对证据条目…' })
  })

  it('citations.ready 经事件流落到助手消息的引用位', async () => {
    const fake = createFakeTransport()
    fake.setEvents([
      makeEvent(1, 'answer.delta', { text: '温度保持区间见证据[[1]]。' }),
      makeEvent(2, 'citations.ready', {
        citations: [
          { n: 1, chunkId: 'c1', documentId: 'd1', revisionId: 'r1', indexVersionId: 'idx-7', page: null, section: '2.1 温度要求', text: '冷链药品运输温度必须保持在 2-8 摄氏度。' }
        ],
        citationErrors: []
      }),
      makeEvent(3, 'run.completed', { status: 'ok' })
    ])
    const thread = createThread(fake)

    await thread.send('conv-1', '温度要求是什么？')

    const assistant = thread.messages.value[1]
    expect(assistant.citations).toHaveLength(1)
    expect(assistant.citations?.[0]?.section).toBe('2.1 温度要求')
    expect(assistant.citationErrors).toEqual([])
  })

  it('run.failed 落 err 终态并保留结构化错误', async () => {
    const fake = createFakeTransport()
    fake.setEvents([
      makeEvent(1, 'run.failed', {
        status: 'err',
        error: { code: 'EMPTY_MODEL_RESPONSE', message: 'provider 返回空回答', stage: '生成', details: null, requestId: null, spanId: 'span-1' }
      })
    ])
    const thread = createThread(fake)

    await thread.send('conv-1', '问题')

    const assistant = thread.messages.value[1]
    expect(assistant.status).toBe('err')
    expect(assistant.error?.code).toBe('EMPTY_MODEL_RESPONSE')
    expect(assistant.error?.message).toBe('provider 返回空回答')
  })

  it('run.cancelled 落 stopped 终态', async () => {
    const fake = createFakeTransport()
    fake.setEvents([makeEvent(1, 'run.cancelled', { status: 'stopped' })])
    const thread = createThread(fake)

    await thread.send('conv-1', '问题')

    expect(thread.messages.value[1].status).toBe('stopped')
  })
})

describe('THREAD-003 受理与流错误路径', () => {
  it('400 受理失败落 err 结构化错误，不订阅事件流', async () => {
    const fake = createFakeTransport()
    fake.setCreateResponse({ status: 400, body: { ok: false, status: 400, code: 'INVALID_INPUT', message: 'query 不能为空' } })
    const thread = createThread(fake)

    await thread.send('conv-1', '问题')

    const assistant = thread.messages.value[1]
    expect(assistant.status).toBe('err')
    expect(assistant.error?.code).toBe('INVALID_INPUT')
    expect(assistant.error?.message).toBe('query 不能为空')
  })

  it('流订阅 404 落 err 终态', async () => {
    const fake = createFakeTransport()
    fake.setEvents([])
    const thread = createThread(fake)
    fake.transport.openStream = async () => ({
      status: 404,
      body: { ok: false, status: 404, code: 'RUN_NOT_FOUND', message: '资源不存在' },
      events: [],
      close: () => undefined,
      done: Promise.resolve()
    })

    await thread.send('conv-1', '问题')

    const assistant = thread.messages.value[1]
    expect(assistant.status).toBe('err')
    expect(assistant.error?.code).toBe('RUN_NOT_FOUND')
  })
})

describe('THREAD-004 停止', () => {
  it('停止携带 runId 调用真实 cancel，并保留部分正文', async () => {
    const fake = createFakeTransport()
    fake.setEvents([makeEvent(1, 'answer.delta', { text: '部分回答' })])
    const thread = createThread(fake)

    await thread.send('conv-1', '问题')
    thread.messages.value[1].status = 'run'
    await thread.stop()

    expect(fake.cancelCalls[0].runId).toBe('run-1')
    expect(thread.messages.value[1].status).toBe('stopped')
    expect(thread.messages.value[1].text).toBe('部分回答')
  })

  it('没有进行中的消息时停止是无操作', () => {
    const fake = createFakeTransport()
    const thread = createThread(fake)

    thread.stop()

    expect(thread.messages.value).toHaveLength(0)
    expect(fake.cancelCalls).toHaveLength(0)
  })
})
