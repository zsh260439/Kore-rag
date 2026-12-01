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
 * 只缓存成功结果：null/undefined 与 `{ ok: false }` 都不落缓存。
 * 否则「重试」按钮在 60 秒内会直接拿到上一次的失败回包，点多少次都不回源。
 */
interface CacheEntry {
  at: number
  value: unknown
}

const DEFAULT_TTL_MS = 60_000
const entries = new Map<string, CacheEntry>()
const inflight = new Map<string, Promise<unknown>>()
/**
 * 失效代次：读请求发出后若发生过失效，它带回来的旧数据不能再写回缓存。
 * 否则「打开页面时发出的慢请求」会在重建成功后落地，把新版本盖回旧列表。
 */
let invalidationEpoch = 0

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

  const epoch = invalidationEpoch
  const task = loader()
    .then((value) => {
      const failed = typeof value === 'object' && value !== null && (value as { ok?: unknown }).ok === false
      if (value !== null && value !== undefined && !failed && epoch === invalidationEpoch) {
        entries.set(key, { at: Date.now(), value })
      }
      return value
    })
    .finally(() => {
      // 只清理自己；失效后同 key 可能已经换成了新的请求
      if (inflight.get(key) === task) inflight.delete(key)
    })
  inflight.set(key, task)
  return task
}

/** 按前缀失效：`kb:<id>` 会清掉该库的统计 / 详情 / 回收站。 */
export function invalidateKnowledgeCache(prefix: string): void {
  invalidationEpoch += 1
  for (const key of entries.keys()) {
    if (key.startsWith(prefix)) entries.delete(key)
  }
  for (const key of inflight.keys()) {
    if (key.startsWith(prefix)) inflight.delete(key)
  }
}

/** 测试与登出用：整表清空。 */
export function clearKnowledgeCache(): void {
  entries.clear()
  inflight.clear()
  invalidationEpoch += 1
}
