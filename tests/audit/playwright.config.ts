import { defineConfig, devices } from '@playwright/test'
const PORT = Number(process.env.E2E_PORT ?? 4391)
export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  workers: Number(process.env.WORKERS ?? 4),
  reporter: 'list',
  timeout: 600_000,
  use: { baseURL: `http://localhost:${PORT}`, serviceWorkers: 'block', actionTimeout: 8000 },
  expect: { timeout: 15_000 },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
