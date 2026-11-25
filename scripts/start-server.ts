/** 本地开发后端启动：真实 PG + 真实 provider，监听 3101。用法：node node_modules/tsx/dist/cli.mjs scripts/start-server.ts */
import { existsSync, readFileSync } from 'node:fs'
import { startServer } from '@kore/server'

/** 只读注入原项目 provider 配置（不写回、不打印 secret）；已存在的环境变量优先。 */
const ENV_FILE = process.env.KORE_PROVIDER_ENV_FILE?.trim() || 'C:\\Users\\123\\Desktop\\Mustfollow-prompt\\apps\\server\\.env.local'
if (existsSync(ENV_FILE)) {
  for (const rawLine of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    if (process.env[key] === undefined) process.env[key] = line.slice(eq + 1).trim()
  }
}

const server = await startServer()
server.on('listening', () => {
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 3101
  console.log(`[kore] backend listening on http://localhost:${port}`)
})
server.on('error', (error) => {
  console.error('[kore] backend error', error)
  process.exit(1)
})