export type MessageRole = 'user' | 'assistant'

export type MessageStatus = 'done' | 'streaming' | 'stopped'

export interface ThreadMessage {
  id: string
  role: MessageRole
  at: string
  text: string
  status: MessageStatus
}
