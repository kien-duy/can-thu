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
    // nhiều test mô phỏng qua mọi loài, mọi hồ (độ hiếm, kinh tế, "Tự chọn", thời gian kéo cá): thêm loài là chậm thêm,
    // trên máy CI có lúc quá 5 s mặc định dù máy nhà chạy 3–4 s (run 47539142870: src/sim/rarity.test.ts sau khi thêm
    // 4 loài Amazon). Test treo thật vẫn bị cắt ở 30 s
    testTimeout: 30_000,
  },
})
