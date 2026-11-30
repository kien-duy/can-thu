import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { pwaPlugin } from './scripts/pwa-plugin.ts'
import { apiPlugin } from './server/vite-plugin.ts'

export default defineConfig({
  plugins: [react(), apiPlugin(), pwaPlugin()],
  build: {
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        spike: resolve(import.meta.dirname, 'spike.html'),
        // service worker: phải nằm ở gốc (/sw.js) để điều khiển cả trang, tên không có hash (trình duyệt tự kiểm tra bản mới)
        sw: resolve(import.meta.dirname, 'src/pwa/sw.ts'),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
    env: { PGLITE_DIR: 'memory' },
    environment: 'node',
  },
})
