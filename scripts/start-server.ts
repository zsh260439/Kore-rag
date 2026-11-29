/** 本地开发后端启动：真实 PG + 真实 provider；端口与 schema 读 lane 根目录 .env.local（KORE_PORT / KORE_SCHEMA）。用法：node node_modules/tsx/dist/cli.mjs scripts/start-server.ts */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** 只读注入 dotenv 文件（不写回、不打印 secret）；已存在的环境变量优先。 */
function loadEnvFile(file: string): void {
  if (!existsSync(file)) return
  for (const rawLine of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    if (process.env[key] === undefined) process.env[key] = line.slice(eq + 1).trim()
  }
}

/**
 * lane 根目录 .env.local 先加载：KORE_PORT / KORE_SCHEMA 在模块初始化时读取，
 * 因此必须在 import @kore/server 之前写进 process.env（故用动态 import）。
 */
loadEnvFile(resolve('.env.local'))

/** 只读注入原项目 provider 配置；已存在的环境变量优先。 */
const ENV_FILE = process.env.KORE_PROVIDER_ENV_FILE?.trim() || 'C:\\Users\\123\\Desktop\\Mustfollow-prompt\\apps\\server\\.env.local'
loadEnvFile(ENV_FILE)

const { startServer } = await import('@kore/server')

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
