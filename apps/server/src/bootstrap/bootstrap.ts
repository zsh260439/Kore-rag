import type { Server } from 'node:http'
import { createAppModule } from '../app.module.js'
import { createHttpServer } from './http.adapter.js'

/** 默认端口；各 lane 用 KORE_PORT 覆盖，避免共用同一端口（见 docs/migration/environment-registry.md）。 */
export const DEFAULT_PORT = Number(process.env.KORE_PORT ?? 3101)

/** 回收站清理检查周期：启动时先清一次，之后每 6 小时扫一次过期文档。 */
const TRASH_PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000

/** 本地开发入口：装配默认模块（real 真实 PG 路径），初始化 runtime schema 后监听端口；fixture 经 ?source=fixture 回退。 */
export async function startServer(
  port: number = DEFAULT_PORT,
  options: { trashPurge?: boolean } = {}
): Promise<Server> {
  const app = createAppModule()
  await app.init()
  const knowledge = app.knowledge?.service
  // 上次进程异常退出可能留下「构建中版本」指针，启动时先清掉
  if (knowledge !== undefined) await knowledge.clearStaleBuildMarkers()
  const server = createHttpServer(
    app.controller,
    app.knowledge?.controller,
    app.tracker,
    app.eval?.controller,
    app.settings?.controller
  )
  server.listen(port)
  if (knowledge !== undefined && options.trashPurge !== false) {
    const purge = (): void => {
      void knowledge.purgeExpiredTrash().catch((error: unknown) => {
        console.warn(`[knowledge] 回收站清理失败：${error instanceof Error ? error.message : String(error)}`)
      })
    }
    purge()
    setInterval(purge, TRASH_PURGE_INTERVAL_MS).unref()
  }
  return server
}
