import type { Server } from 'node:http'
import { createChatModule } from './chat.module.js'
import { createHttpServer } from './http.adapter.js'

/** 预留端口：rag-backend lane（见 docs/migration/environment-registry.md）。 */
export const DEFAULT_PORT = 3101

/** 本地开发入口：装配默认 fixture 模块并监听端口。生产持久化/provider 落地后替换模块配置。 */
export function startServer(port: number = DEFAULT_PORT): Server {
  const module = createChatModule()
  const server = createHttpServer(module.controller)
  server.listen(port)
  return server
}
