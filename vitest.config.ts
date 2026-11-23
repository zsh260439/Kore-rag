import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const shareTypeEntry = fileURLToPath(new URL('./apps/share-type/src/index.ts', import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@kore/share-type': shareTypeEntry
    }
  },
  test: {
    environment: 'node',
    include: ['apps/server/tests/**/*.test.ts', 'apps/client/src/**/*.test.ts', 'tests/e2e/**/*.test.ts'],
    reporters: ['default'],
    testTimeout: 15000
  }
})
