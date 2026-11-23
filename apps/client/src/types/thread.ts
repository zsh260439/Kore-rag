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
  process?: MessageProcess
  error?: PublicError
}
