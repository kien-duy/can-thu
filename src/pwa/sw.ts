/**
 * Service worker của Cần Thủ: lưu sẵn vỏ trang và mọi file build để game mở được khi mất mạng.
 * Vite build file này thành /sw.js (vite.config.ts); plugin scripts/pwa-plugin.ts thay hai chỗ giữ chỗ bên dưới
 * bằng mã bản build và danh sách file cần lưu. Chỉ đăng ký ở bản production (src/pwa/register.ts).
 *
 * Bản mới: cài xong thì nằm chờ, trang hiện "Có bản mới, tải lại"; người chơi bấm thì trang nhắn 'skip-waiting',
 * bản mới kích hoạt, xoá cache cũ, trang tải lại. Không tự kích hoạt giữa chừng để khỏi trộn file hai bản.
 */
import { cacheName, staleCaches, strategyFor } from './strategy'

declare const self: ServiceWorkerGlobalScope

const BUILD = '__CAN_THU_BUILD__'
const PRECACHE = JSON.parse('__CAN_THU_PRECACHE__') as string[]
const CACHE = cacheName(BUILD)
const SHELL = '/index.html'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(staleCaches(names, BUILD).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (e) => {
  if ((e.data as { type?: string } | null)?.type === 'skip-waiting') void self.skipWaiting()
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const s = strategyFor(new URL(req.url), self.location.origin, req.mode, req.method)
  if (s === 'page') e.respondWith(page(req))
  else if (s === 'asset') e.respondWith(asset(req))
})

async function page(req: Request): Promise<Response> {
  try {
    return await fetch(req)
  } catch {
    const hit = await caches.match(SHELL, { cacheName: CACHE })
    return hit ?? Response.error()
  }
}

async function asset(req: Request): Promise<Response> {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok && res.type === 'basic') void cache.put(req, res.clone())
  return res
}

// Bấm vào thông báo "Phao đang động": quay về tab game đang mở, không có thì mở mới.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const tab = list.find((c) => new URL(c.url).origin === self.location.origin)
      return tab ? tab.focus().then(() => undefined) : self.clients.openWindow('/').then(() => undefined)
    }),
  )
})
