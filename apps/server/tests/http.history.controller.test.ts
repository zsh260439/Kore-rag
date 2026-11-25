import type { AnswerGenerator } from '../src/modules/runs/rag-run-executor.js'
import type { RunSnapshot, SendMessageBody } from '@kore/share-type'
import { describe, expect, it } from 'vitest'
import { createChatModule } from '../src/modules/chat/chat.module.js'
import { CORPUS } from './fixtures/corpus.js'
import { createGenerator } from './fixtures/generator.js'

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

async function sendConversation(
  mod: ReturnType<typeof createHarness>,
  conversationId: string,
  overrides: Partial<SendMessageBody>
): Promise<string> {
  const sent = await mod.controller.sendMessage(conversationId, body(overrides))
  const runId = (sent.body as { snapshot: RunSnapshot }).snapshot.runId
  await mod.tracker.waitFor(runId)
  return runId
}

describe('T-12 会话与历史（controller）', () => {
  it('GET 会话列表：两个会话各一条终态 run，返回摘要且带 mode/think/processKind/lastStatus/runCount', async () => {
    const mod = createHarness(createGenerator(['按规范保持 2-8 摄氏度[1]。']))
    await sendConversation(mod, 'conv-a', { clientMessageId: 'msg-a' })
    await sendConversation(mod, 'conv-b', { clientMessageId: 'msg-b', query: '冷藏车预冷要求是什么' })

    const res = await mod.controller.listConversations()

    expect(res.status).toBe(200)
    const conversations = (res.body as { conversations: Array<Record<string, unknown>> }).conversations
    expect(conversations).toHaveLength(2)
    const byId = Object.fromEntries(conversations.map((item) => [item.conversationId, item]))
    expect(byId['conv-a']).toMatchObject({
      mode: 'rag',
      think: false,
      processKind: 'dots',
      lastStatus: 'ok',
      runCount: 1,
      messageCount: 2,
      title: '冷链药品运输温度要求'
    })
    expect(byId['conv-b'].title).toBe('冷藏车预冷要求是什么')
  })

  it('GET 会话消息：user/assistant 配对，assistant 文本来自终态 payload，runId 一致；未知会话 404', async () => {
    const mod = createHarness(createGenerator(['按规范保持 2-8 摄氏度[1]。']))
    const runId = await sendConversation(mod, 'conv-a', { clientMessageId: 'msg-a' })

    const res = await mod.controller.listConversationMessages('conv-a')

    expect(res.status).toBe(200)
    const messages = (res.body as { messages: Array<Record<string, unknown>> }).messages
    expect(messages).toHaveLength(2)
    expect(messages[0]).toMatchObject({ role: 'user', text: '冷链药品运输温度要求', runId })
    expect(messages[1]).toMatchObject({
      role: 'assistant',
      text: '按规范保持 2-8 摄氏度[1]。',
      status: 'ok',
      runId,
      processKind: 'dots'
    })

    const missing = await mod.controller.listConversationMessages('conv-missing')
    expect(missing.status).toBe(404)
    expect((missing.body as { code: string }).code).toBe('NOT_FOUND')
  })

  it('GET run 列表：返回每条 run 的 mode/think/processKind/status/query，供链路追踪面板索引', async () => {
    const mod = createHarness(createGenerator(['按规范保持 2-8 摄氏度[1]。']))
    await sendConversation(mod, 'conv-a', { clientMessageId: 'msg-a' })
    await sendConversation(mod, 'conv-b', { clientMessageId: 'msg-b', query: '冷藏车预冷要求是什么' })

    const res = await mod.controller.listRuns()

    expect(res.status).toBe(200)
    const runs = (res.body as { runs: Array<Record<string, unknown>> }).runs
    expect(runs).toHaveLength(2)
    expect(runs[0]).toMatchObject({
      conversationId: 'conv-a',
      mode: 'rag',
      think: false,
      processKind: 'dots',
      status: 'ok',
      query: '冷链药品运输温度要求'
    })
  })
})

describe('T-12 附件上传（controller）', () => {
  it('合法附件返回 201 元数据快照，storage 标记 memory-fixture，不落盘', () => {
    const mod = createHarness(createGenerator(['不会执行']))

    const res = mod.controller.uploadAttachment({ name: '规范.md', sizeBytes: 2048 })

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      attachment: { name: '规范.md', sizeBytes: 2048, ext: 'md', storage: 'memory-fixture' }
    })
  })

  it('空名称与超过 50MB 上限均返回 400 INVALID_INPUT', () => {
    const mod = createHarness(createGenerator(['不会执行']))

    const empty = mod.controller.uploadAttachment({ name: '   ', sizeBytes: 10 })
    expect(empty.status).toBe(400)
    expect((empty.body as { code: string }).code).toBe('INVALID_INPUT')

    const tooLarge = mod.controller.uploadAttachment({ name: '大文件.pdf', sizeBytes: 50 * 1024 * 1024 + 1 })
    expect(tooLarge.status).toBe(400)
    expect((tooLarge.body as { code: string }).code).toBe('INVALID_INPUT')
  })
})
