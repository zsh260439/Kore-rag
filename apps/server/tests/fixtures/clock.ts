export interface Clock {
  now(): string
  nowMs(): number
  advance(ms: number): void
}

/** 固定起点 + 显式推进，避免测试依赖真实时间。 */
export function createClock(startIso = '2026-11-23T00:00:00.000Z'): Clock {
  let current = Date.parse(startIso)

  return {
    now(): string {
      return new Date(current).toISOString()
    },
    nowMs(): number {
      return current
    },
    advance(ms: number): void {
      current += ms
    }
  }
}
