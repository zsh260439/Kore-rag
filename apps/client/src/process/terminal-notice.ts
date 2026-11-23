import type { PublicError, RunStatus } from '@kore/share-type'

export interface TerminalNotice {
  tag: '失败' | '已停止' | null
  halt: string | null
  error: PublicError | null
}

/** err/stopped 终态通知：只反映真实状态与结构化错误，不编造文案。 */
export function terminalNoticeOf(status: RunStatus, text: string, error?: PublicError): TerminalNotice {
  if (status === 'err') {
    return {
      tag: '失败',
      halt: text.trim() ? null : '本次生成失败，没有产生回答。',
      error: error ?? null
    }
  }
  if (status === 'stopped') {
    return {
      tag: '已停止',
      halt: text.trim() ? null : '已停止生成，本次没有产生回答。',
      error: null
    }
  }
  return { tag: null, halt: null, error: null }
}