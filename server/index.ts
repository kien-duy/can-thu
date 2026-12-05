// Server production: một tiến trình phục vụ cả API (/api) lẫn bản build trong dist/.
// Chạy bằng `npm start` (sau `npm run build`). Khi dev, Vite gắn cùng API vào dev server (vite.config.ts).
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { secureHeaders } from 'hono/secure-headers'
import { createApp, optionsFromEnv } from './app'
import { closeDb, getDb } from './db/client'
import { startSweeper, sweepIntervalFromEnv } from './sweep'

const port = Number(process.env.PORT || 8787)
const hostname = process.env.HOST ?? '0.0.0.0'
process.env.PORT = String(port) // tên cookie phiên đọc PORT

const root = new Hono()
// Header bảo mật mặc định của Hono (nosniff, chặn nhúng iframe từ site khác, HSTS, COOP/CORP same-origin...).
// Chưa đặt Content-Security-Policy: cần thử với Three.js, Plausible và đăng nhập Google trước (TODO.md).
// Phải gắn trước mọi route: handler trả lời xong thì middleware gắn sau không chạy.
root.use('*', secureHeaders())
// /health cho Cloud Run: Cloud Run giữ riêng mọi đường dẫn tận cùng bằng "z", nên /healthz không tới được từ ngoài.
// Giữ /healthz cho Playwright (playwright.config.ts) và host khác.
root.get('/health', (c) => c.json({ ok: true }))
root.get('/healthz', (c) => c.json({ ok: true }))
root.route('/', createApp(optionsFromEnv(getDb)))
// sw.js, trang và manifest: luôn hỏi lại server (bản mới phải tới được ngay); file trong /assets có hash nên lưu mãi
root.use('*', async (c, next) => {
  await next()
  const p = c.req.path
  if (p === '/sw.js' || p === '/manifest.webmanifest' || !p.startsWith('/assets/')) {
    if (!p.startsWith('/api/') && c.res.ok && !c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-cache')
  }
})
root.use('/assets/*', serveStatic({ root: './dist', onFound: (_p, c) => void c.header('Cache-Control', 'public, max-age=31536000, immutable') }))
root.use('*', serveStatic({ root: './dist' }))
// Mọi đường khác (không phải /api) trả về trang game.
root.get('*', serveStatic({ path: './dist/index.html' }))

// Mở DB (và chạy migration) trước khi nhận request đầu tiên.
await getDb()
const server = serve({ fetch: root.fetch, port, hostname }, () => {
  console.log(`> Cần Thủ: http://localhost:${port}`)
})
// Dọn phiên hết hạn và khách bỏ hoang: lần đầu sau 5 giây, rồi mỗi SWEEP_INTERVAL_MIN phút (mặc định 6 giờ).
const stopSweeper = startSweeper(getDb, sweepIntervalFromEnv())

let closing = false
const stop = (signal: string) => {
  if (closing) return
  closing = true
  console.log(`> ${signal}: đang đóng`)
  setTimeout(() => process.exit(1), 10_000).unref()
  stopSweeper()
  server.close()
  closeDb()
    .catch((e) => console.error('đóng DB lỗi', e))
    .finally(() => process.exit(0))
}
process.on('SIGINT', () => stop('SIGINT'))
process.on('SIGTERM', () => stop('SIGTERM'))
