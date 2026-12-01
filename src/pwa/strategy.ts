/**
 * Service worker xử lý request nào, theo cách nào. Hàm thuần để test được ngoài trình duyệt; chỉ `sw.ts` dùng
 * (đừng import từ code trang, kẻo bundler tách thành chunk chung và sw.js có lệnh `import`).
 *
 * - 'page': mở trang game. Lấy từ mạng trước (luôn có bản mới nhất), mất mạng thì trả trang đã lưu.
 * - 'asset': file build có hash trong tên, icon, manifest, model 3D (/models), ảnh cá (/fish). Lấy từ cache trước, chưa có thì tải rồi lưu.
 *   Model không có hash trong tên, nhưng cache đặt theo bản build nên bản mới tải lại cả bộ.
 * - 'skip': để trình duyệt tự lo. Gồm mọi thứ dưới /api (ghi cá, tài khoản: đã có hàng đợi offline trong
 *   src/data/outbox.ts, không bao giờ được trả bản cũ), /healthz, chính sw.js, trang khác (spike.html), host khác.
 */
export type Strategy = 'page' | 'asset' | 'skip'

export function strategyFor(url: URL, origin: string, mode: RequestMode | string, method = 'GET'): Strategy {
  if (method !== 'GET' || url.origin !== origin) return 'skip'
  const p = url.pathname
  if (p === '/api' || p.startsWith('/api/') || p === '/healthz' || p === '/sw.js') return 'skip'
  if (mode === 'navigate') return p === '/' || p === '/index.html' || !/\.[a-z0-9]+$/i.test(p) ? 'page' : 'skip'
  if (p.startsWith('/assets/') || p.startsWith('/icons/') || p.startsWith('/models/') || p.startsWith('/fish/') || p === '/manifest.webmanifest') return 'asset'
  return 'skip'
}

/** Tên cache theo bản build: bản mới có tên mới, lúc kích hoạt thì xoá mọi cache cũ cùng tiền tố. */
export const CACHE_PREFIX = 'can-thu-'
export const cacheName = (build: string) => `${CACHE_PREFIX}${build}`
export const staleCaches = (names: string[], build: string) => names.filter((n) => n.startsWith(CACHE_PREFIX) && n !== cacheName(build))
