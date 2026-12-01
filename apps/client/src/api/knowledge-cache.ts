/**
 * 知识库读缓存与路由快照。
 *
 * 两层职责分开：
 * 1. 接口缓存（内存，TTL 60s）：防重复请求与并发单飞；写操作按前缀失效。
 * 2. 路由快照（sessionStorage）：记住上一次渲染用的数据；再次进入列表/详情
 *    直接同步恢复，不显示加载态、不发请求，整页刷新也不丢。
 *
 * 写操作会同时作废快照；重建轮询只清接口缓存，不能把快照也打掉。
 */
interface CacheEntry {
  at: number
  value: unknown
}

interface SnapshotEntry {
  at: number
  epoch: number
  value: unknown
}

const DEFAULT_TTL_MS = 60_000
const SNAPSHOT_STORAGE_KEY = 'kore:knowledge-snapshots:v1'
const entries = new Map<string, CacheEntry>()
const inflight = new Map<string, Promise<unknown>>()
const snapshots = new Map<string, SnapshotEntry>()

/**
 * 失效代次：读请求发出后若发生过失效，它带回来的旧数据不能再写回缓存；
 * 快照也用它判断是否仍对应当前数据版本。会话内持久化时一并保存。
 */
let invalidationEpoch = 0

function loadPersistedSnapshots(): void {
  if (typeof sessionStorage === 'undefined') return
  // F5 是显式刷新：清掉快照重新取数；SPA 内的路由往返仍复用快照
  const navigation =
    typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function'
      ? undefined
      : (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)
  if (navigation?.type === 'reload') {
    sessionStorage.removeItem(SNAPSHOT_STORAGE_KEY)
    return
  }
  try {
    const raw = sessionStorage.getItem(SNAPSHOT_STORAGE_KEY)
    if (raw === null) return
    const stored = JSON.parse(raw) as {
      epoch?: unknown
      entries?: Array<[string, SnapshotEntry]>
    }
    invalidationEpoch = typeof stored.epoch === 'number' ? stored.epoch : 0
    for (const [key, entry] of stored.entries ?? []) {
      if (entry.epoch === invalidationEpoch) snapshots.set(key, entry)
    }
  } catch {
    sessionStorage.removeItem(SNAPSHOT_STORAGE_KEY)
  }
}

function persistSnapshots(): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(
      SNAPSHOT_STORAGE_KEY,
      JSON.stringify({ epoch: invalidationEpoch, entries: [...snapshots] })
    )
  } catch {
    // 隐私模式或超配额时只保留内存快照
  }
}

loadPersistedSnapshots()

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

/**
 * 只清接口缓存，不推进失效代次：重建轮询每 2 秒用一次，
 * 若走完整失效会把路由快照也打掉，退出重进又变成加载态。
 */
export function invalidateKnowledgeReadCache(prefix: string): void {
  for (const key of entries.keys()) {
    if (key.startsWith(prefix)) entries.delete(key)
  }
  for (const key of inflight.keys()) {
    if (key.startsWith(prefix)) inflight.delete(key)
  }
}

/** 写操作失效：清接口缓存、推进代次并作废全部路由快照。 */
export function invalidateKnowledgeCache(prefix: string): void {
  invalidateKnowledgeReadCache(prefix)
  invalidationEpoch += 1
  snapshots.clear()
  persistSnapshots()
}

/** 同步读取路由快照；写过数据导致代次变化时返回 null。 */
export function readKnowledgeSnapshot<T>(key: string): T | null {
  const entry = snapshots.get(key)
  if (entry === undefined || entry.epoch !== invalidationEpoch) return null
  return entry.value as T
}

/** 记录本次渲染所用的数据，供下次进入同一路由同步恢复。 */
export function writeKnowledgeSnapshot(key: string, value: unknown): void {
  snapshots.set(key, { at: Date.now(), epoch: invalidationEpoch, value })
  persistSnapshots()
}

/** 测试与登出用：清掉全部路由快照。 */
export function clearKnowledgeSnapshots(): void {
  snapshots.clear()
  persistSnapshots()
}

/** 测试与登出用：整表清空并推进代次。 */
export function clearKnowledgeCache(): void {
  entries.clear()
  inflight.clear()
  snapshots.clear()
  invalidationEpoch += 1
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(SNAPSHOT_STORAGE_KEY)
  }
}
