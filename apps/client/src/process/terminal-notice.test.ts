import { describe, expect, it } from 'vitest'
import type { PublicError } from '@kore/share-type'
import { terminalNoticeOf } from './terminal-notice'

const error: PublicError = {
  code: 'EMPTY_MODEL_RESPONSE',
  message: 'provider 返回空回答，已按失败终止本次 run',
  stage: '生成',
  details: null,
  requestId: null,
  spanId: 'span-1'
}

describe('TERMINAL-001 err 终态', () => {
  it('err 且无答案：失败标签 + 占位文案 + 真实错误', () => {
    const notice = terminalNoticeOf('err', '', error)

    expect(notice.tag).toBe('失败')
    expect(notice.halt).toBe('本次生成失败，没有产生回答。')
    expect(notice.error).toEqual(error)
  })

  it('err 且已有部分答案：保留答案，不显示占位文案', () => {
    const notice = terminalNoticeOf('err', '部分回答', error)

    expect(notice.tag).toBe('失败')
    expect(notice.halt).toBeNull()
    expect(notice.error).toEqual(error)
  })
})

describe('TERMINAL-002 stopped 与正常终态', () => {
  it('stopped 且无答案：保持既有已停止文案', () => {
    const notice = terminalNoticeOf('stopped', '')

    expect(notice.tag).toBe('已停止')
    expect(notice.halt).toBe('已停止生成，本次没有产生回答。')
    expect(notice.error).toBeNull()
  })

  it('ok / run 不产生终态通知', () => {
    expect(terminalNoticeOf('ok', '回答')).toEqual({ tag: null, halt: null, error: null })
    expect(terminalNoticeOf('run', '')).toEqual({ tag: null, halt: null, error: null })
  })
})