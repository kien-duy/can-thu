/**
 * Đăng ký service worker (chỉ bản production: `npm run build`, `npm start`; khi dev không có sw.js).
 * Có bản mới đã tải xong và đang chờ thì gọi `onUpdate(apply)`; `apply()` bảo bản mới kích hoạt rồi tải lại trang.
 */
export function registerServiceWorker(onUpdate: (apply: () => void) => void): void {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  const sw = navigator.serviceWorker
  const offer = (waiting: ServiceWorker) =>
    onUpdate(() => {
      let reloaded = false
      sw.addEventListener('controllerchange', () => {
        if (reloaded) return
        reloaded = true
        location.reload()
      })
      waiting.postMessage({ type: 'skip-waiting' })
    })
  const start = async () => {
    try {
      const reg = await sw.register('/sw.js', { scope: '/' })
      // lần đầu cài (chưa có bản cũ điều khiển trang) thì không có gì để "tải lại"
      if (reg.waiting && sw.controller) offer(reg.waiting)
      reg.addEventListener('updatefound', () => {
        const next = reg.installing
        next?.addEventListener('statechange', () => {
          if (next.state === 'installed' && sw.controller) offer(next)
        })
      })
      // người chơi để tab mở cả ngày: quay lại tab thì hỏi server xem có bản mới không
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) void reg.update().catch(() => undefined)
      })
    } catch {
      /* trình duyệt chặn (chế độ riêng tư, http không phải localhost): game vẫn chạy, chỉ không mở được khi mất mạng */
    }
  }
  if (document.readyState === 'complete') void start()
  else addEventListener('load', () => void start(), { once: true })
}

/** Gửi thông báo hệ thống qua service worker nếu có (điện thoại Android chỉ cho cách này), không thì dùng `new Notification`. */
export async function showNotice(title: string, options: NotificationOptions, onClick?: () => void): Promise<void> {
  try {
    const reg = typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
    if (reg?.active) return await reg.showNotification(title, options)
  } catch {
    /* rơi xuống cách cũ */
  }
  const n = new Notification(title, options)
  n.onclick = () => {
    onClick?.()
    n.close()
  }
}
