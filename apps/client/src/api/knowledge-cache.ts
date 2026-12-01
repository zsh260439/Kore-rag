/**
 * 知识库读接口的进程内缓存。
 *
 * 为什么要它：进入知识库会同时拉列表 / 统计 / 文档三份数据，切页签或返回再进来又重拉一遍。
 *
 * 设计（面试可讲的三点）：
 * 1. TTL 60s：数据最多陈旧一分钟，过期自动回源，不依赖手动刷新。
 * 2. 单飞（single-flight）：同一 key 的并发请求只发一次，后来者复用同一个 Promise。
 * 3. 写操作显式失效：上传 / 删除 / 恢复 / 重建 / 切版本都会让对应前缀的缓存立刻作废，
 *    保证「我改完马上看到」而不是等 TTL。
 *
 * 只缓存成功结果：失败（null/undefined）不落缓存，避免一次网络抖动被记住一分钟。
 */
interface CacheEntry {
  at: number
  value: unknown
}

const DEFAULT_TTL_MS = 60_000
const entries = new Map<string, CacheEntry>()
const inflight = new Map<string, Promise<unknown>>()

export function knowledgeCacheKey(...parts: Array<string | null>): string {
  return parts.filter((part): part is string => part !== null).join('|')
}

export async function cachedKnowledgeRead<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS
): Promise<T> {
  const hit = entries.get(key)
  if (hit !== undefined && Date.now() - hit.at < ttlMs) return hit.value as T

  const pending = inflight.get(key)
  if (pending !== undefined) return pending as Promise<T>

  const task = loader()
    .then((value) => {
      if (value !== null && value !== undefined) entries.set(key, { at: Date.now(), value })
      return value
    })
    .finally(() => {
      inflight.delete(key)
    })
  inflight.set(key, task)
  return task
}

/** 按前缀失效：`kb:<id>` 会清掉该库的统计 / 详情 / 回收站。 */
export function invalidateKnowledgeCache(prefix: string): void {
  for (const key of entries.keys()) {
    if (key.startsWith(prefix)) entries.delete(key)
  }
}

/** 测试与登出用：整表清空。 */
export function clearKnowledgeCache(): void {
  entries.clear()
  inflight.clear()
}
