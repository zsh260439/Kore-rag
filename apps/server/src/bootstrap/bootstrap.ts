import type { Server } from 'node:http'
import { createAppModule } from '../app.module.js'
import { createHttpServer } from './http.adapter.js'

/** 默认端口；各 lane 用 KORE_PORT 覆盖，避免共用同一端口（见 docs/migration/environment-registry.md）。 */
export const DEFAULT_PORT = Number(process.env.KORE_PORT ?? 3101)

/** 本地开发入口：装配默认模块（real 真实 PG 路径），初始化 runtime schema 后监听端口；fixture 经 ?source=fixture 回退。 */
export async function startServer(port: number = DEFAULT_PORT): Promise<Server> {
  const app = createAppModule()
  await app.init()
  const server = createHttpServer(
    app.controller,
    app.knowledge?.controller,
    app.tracker,
    app.eval?.controller,
    app.settings?.controller
  )
  server.listen(port)
  return server
}
