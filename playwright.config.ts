import { defineConfig, devices } from '@playwright/test'
const PORT = Number(process.env.E2E_PORT ?? 4173)

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // CI chạy WebKit vẽ 3D bằng CPU rất chậm: các test chơi theo thời gian thật có lúc lệch nhịp; cho thử lại thêm một lần
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  // locale vi-VN: game chọn ngôn ngữ theo navigator.language; các e2e cũ khớp chữ tiếng Việt nên ép tiếng Việt,
  // không phụ thuộc ngôn ngữ của máy chạy test. Test tiếng Anh (i18n.spec.ts) tự đặt locale en-US.
  // timezoneId: trình duyệt dùng đúng múi giờ của tiến trình chạy test (WebKit không tự đọc biến TZ như Chromium),
  // để giờ trong test (vd. world.spec.ts đặt đồng hồ trang về 10:00) và giờ trong trang là một.
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    locale: 'vi-VN',
    timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone,
    // tắt hướng dẫn từng bước (người mới mở game là tự hiện), để các test cũ không vướng thẻ hướng dẫn. Áp cho cả
    // browser.newContext() trong test. tests/e2e/tutorial.spec.ts tự xoá để chạy hướng dẫn như người mới.
    // Báo Chợ Cá: coi như đã đọc tới năm 9999, để tờ báo không tự mở chắn màn chọn chỗ ở các test có sẵn cá trong sổ
    // tay; tests/e2e/news.spec.ts tự xoá.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://localhost:${PORT}`,
          localStorage: [
            { name: 'can-thu:tutorial', value: '{"status":"off","step":"ticket","did":{}}' },
            { name: 'can-thu:news-seen', value: '9999-12-31' },
            // không tự có kẻ trộm ở ?fast=1 (tha mất cá trong rọng của test khác); thieves.spec xoá khoá này
            { name: 'can-thu:e2e-no-thieves', value: '1' },
          ],
        },
      ],
    },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    // Bản production thật (API + dist trên một cổng), DB PGlite trong bộ nhớ: mỗi lần chạy là DB trống.
    command: `npm run build && PORT=${PORT} PGLITE_DIR=memory npm start`,
    url: `http://localhost:${PORT}/healthz`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
