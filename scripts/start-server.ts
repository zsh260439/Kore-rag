/** 本地开发后端启动：真实 PG 装配，监听 3101。用法：node node_modules/tsx/dist/cli.mjs scripts/start-server.ts */
import { startServer } from '@kore/server'

const server = startServer()
server.on('listening', () => {
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 3101
  console.log(`[kore] backend listening on http://localhost:${port}`)
})
server.on('error', (error) => {
  console.error('[kore] backend error', error)
  process.exit(1)
})