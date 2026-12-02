/**
 * 负责：知识库后台维护——启动时清一次回收站过期文档，之后按固定周期复查。
 * 不负责：HTTP 路由、构建编排、文档读写。
 * 被谁调用：knowledge.module 装配，bootstrap 只负责 start/stop。
 */
import type { KnowledgeService } from './knowledge.service.js'

export const TRASH_PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000

export interface KnowledgeMaintenance {
  start(): void
  stop(): void
}

export function createKnowledgeMaintenance(
  service: Pick<KnowledgeService, 'purgeExpiredTrash'>,
  intervalMs: number = TRASH_PURGE_INTERVAL_MS
): KnowledgeMaintenance {
  let timer: ReturnType<typeof setInterval> | null = null

  const purge = (): void => {
    void service.purgeExpiredTrash().catch((error: unknown) => {
      console.warn(`[knowledge] 回收站清理失败：${error instanceof Error ? error.message : String(error)}`)
    })
  }

  return {
    start(): void {
      if (timer !== null) return
      purge()
      timer = setInterval(purge, intervalMs)
      timer.unref()
    },
    stop(): void {
      if (timer === null) return
      clearInterval(timer)
      timer = null
    }
  }
}
