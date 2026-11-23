import { describe, expect, it } from 'vitest'
import { useThread } from './use-thread'

function createThread() {
  let n = 0

  return useThread({ now: () => '09:20', nextId: () => `t-${(n += 1)}` })
}

describe('THREAD-001 发送', () => {
  it('空输入与纯空白不发送，也不产生消息', () => {
    const thread = createThread()

    thread.send('   ')

    expect(thread.messages.value).toHaveLength(0)
    expect(thread.canSend.value).toBe(false)
  })

  it('发送后先落一条用户消息，再落一条 dots 态的助手消息', () => {
    const thread = createThread()

    thread.send('偏差记录要留哪些字段？')

    expect(thread.messages.value).toHaveLength(2)
    expect(thread.messages.value[0]).toMatchObject({ role: 'user', text: '偏差记录要留哪些字段？', status: 'ok' })
    expect(thread.messages.value[1].role).toBe('assistant')
    expect(thread.messages.value[1].status).toBe('run')
    expect(thread.messages.value[1].text).toBe('')
    expect(thread.messages.value[1].process).toEqual({ kind: 'dots', narrative: '', hasAnswerDelta: false })
    expect(thread.running.value).toBe(true)
  })

  it('生成中再次发送被忽略，不重复入队', () => {
    const thread = createThread()

    thread.send('第一个问题')
    thread.send('第二个问题')

    expect(thread.messages.value).toHaveLength(2)
    expect(thread.draft.value).toBe('')
  })
})

describe('THREAD-002 停止', () => {
  it('停止把进行中的助手消息置为 stopped，不编造回答', () => {
    const thread = createThread()
    thread.send('问题')

    thread.stop()

    expect(thread.messages.value[1].status).toBe('stopped')
    expect(thread.messages.value[1].text).toBe('')
    expect(thread.running.value).toBe(false)
  })

  it('没有进行中的消息时停止是无操作', () => {
    const thread = createThread()

    thread.stop()

    expect(thread.messages.value).toHaveLength(0)
  })
})
