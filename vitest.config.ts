import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// 各 lane 在自身 Worktree 根目录放 .env.local 隔离 KORE_SCHEMA / 端口；测试与 dev 共用同一份。
const envFile = fileURLToPath(new URL('./.env.local', import.meta.url))
if (existsSync(envFile)) {
  for (const rawLine of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    if (process.env[key] === undefined) process.env[key] = line.slice(eq + 1).trim()
  }
}

const shareTypeEntry = fileURLToPath(new URL('./apps/share-type/src/index.ts', import.meta.url))
const clientSrc = fileURLToPath(new URL('./apps/client/src', import.meta.url))
const vueEntry = fileURLToPath(
  new URL('./apps/client/node_modules/vue/dist/vue.runtime.esm-bundler.js', import.meta.url),
)

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: [
      { find: /^@kore\/share-type$/, replacement: shareTypeEntry },
      { find: /^@\//, replacement: `${clientSrc}/` },
      { find: /^vue$/, replacement: vueEntry }
    ]
  },
  test: {
    environment: 'node',
    server: {
      deps: {
        inline: ['@vue/test-utils']
      }
    },
    include: ['apps/server/tests/**/*.test.ts', 'apps/client/src/**/*.test.ts', 'tests/e2e/**/*.test.ts'],
    reporters: ['default'],
    testTimeout: 15000
  }
})
