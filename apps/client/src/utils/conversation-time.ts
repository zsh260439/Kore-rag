export type ConversationGroup = '今天' | '昨天' | '更早'

const DAY_MS = 24 * 60 * 60 * 1000

function startOfDay(ts: number): number {
  const date = new Date(ts)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

function bucketOf(updatedAt: number, now: number): ConversationGroup {
  const diffDays = Math.round((startOfDay(now) - startOfDay(updatedAt)) / DAY_MS)
  if (diffDays <= 0) return '今天'
  if (diffDays === 1) return '昨天'
  return '更早'
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** 按时间戳派生会话分组；时间戳缺失返回 null，由界面按 null 语义处理。 */
export function conversationGroup(updatedAt: number | null, now: number): ConversationGroup | null {
  if (updatedAt === null) return null
  return bucketOf(updatedAt, now)
}

/** 派生列表相对时间；时间戳缺失显示 —，不编造日期。 */
export function relativeTime(updatedAt: number | null, now: number): string {
  if (updatedAt === null) return '—'
  const date = new Date(updatedAt)
  const bucket = bucketOf(updatedAt, now)
  if (bucket === '今天') return `${pad(date.getHours())}:${pad(date.getMinutes())}`
  if (bucket === '昨天') return '昨天'
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
