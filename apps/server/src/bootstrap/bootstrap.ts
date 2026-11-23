import type { Server } from 'node:http'
import { createChatModule } from '../modules/chat/chat.module.js'
import { createHttpServer } from './http.adapter.js'

/** 预留端口：rag-backend lane（见 docs/migration/environment-registry.md）。 */
export const DEFAULT_PORT = 3101

/** 本地开发入口：装配默认模块（real 真实 PG 路径）并监听端口；fixture 经 ?source=fixture 回退。 */
export function startServer(port: number = DEFAULT_PORT): Server {
  const module = createChatModule()
  const server = createHttpServer(module.controller)
  server.listen(port)
  return server
}
