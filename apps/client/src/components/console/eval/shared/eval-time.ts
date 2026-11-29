/**
 * 评测台时间展示口径，对齐 koreai-app.html：
 * - 当天只给时分（15:58）
 * - 前一天前缀「昨天」（昨天 19:12）
 * - 更早给月-日 时:分（11-17 18:20）
 * `now` 由调用方注入，测试可固定基准时刻，不读系统时钟。
 */
export function formatEvalTime(iso: string, now: Date): string {
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const dayDiff = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) /
      86_400_000
  )
  if (dayDiff === 0) return clock
  if (dayDiff === 1) return `昨天 ${clock}`
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${clock}`
}
