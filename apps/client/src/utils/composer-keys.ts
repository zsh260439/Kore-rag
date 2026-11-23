export interface EnterLikeEvent {
  key: string
  isComposing: boolean
  shiftKey: boolean
  altKey: boolean
}

/** Enter 发送判定：输入法组字中的 Enter 是选词，Shift/Alt+Enter 是换行，均不发送。 */
export function shouldSendOnEnter(event: EnterLikeEvent): boolean {
  if (event.key !== 'Enter') return false
  if (event.isComposing) return false
  return !event.shiftKey && !event.altKey
}