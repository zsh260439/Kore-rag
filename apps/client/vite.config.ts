import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@kore/share-type': fileURLToPath(new URL('../share-type/src/index.ts', import.meta.url))
    }
  },
  server: { port: Number(process.env.VITE_PORT ?? 5173), strictPort: true },
  preview: { port: Number(process.env.VITE_PREVIEW_PORT ?? 4173), strictPort: true }
})
