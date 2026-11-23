import type { ProcessKind, PublicError, RunStatus } from '@kore/share-type'

export type MessageRole = 'user' | 'assistant'

export interface MessageProcess {
  kind: ProcessKind
  narrative: string
  hasAnswerDelta: boolean
}

export interface ThreadMessage {
  id: string
  role: MessageRole
  at: string
  text: string
  status: RunStatus
  /** 后端 run 标识；受理成功后回填，停止/流订阅复用。 */
  runId?: string | null
  process?: MessageProcess
  error?: PublicError
}
