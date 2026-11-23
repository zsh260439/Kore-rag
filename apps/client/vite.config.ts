import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@kore/share-type': fileURLToPath(new URL('../share-type/src/index.ts', import.meta.url))
    }
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true }
})
