/**
 * Đăng ký service worker (chỉ bản production: `npm run build`, `npm start`; khi dev không có sw.js).
 * Có bản mới đã tải xong và đang chờ thì gọi `onUpdate(apply)`; `apply()` bảo bản mới kích hoạt rồi tải lại trang.
 */
export function registerServiceWorker(onUpdate: (apply: () => void) => void): void {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  const sw = navigator.serviceWorker
  let reg: ServiceWorkerRegistration | undefined
  // Chỉ báo khi thật sự có bản mới đang chờ, và trang đang do một bản khác (bản cũ) điều khiển. Lần cài đầu thì
  // không: máy chậm có khi nhận sự kiện 'installed' trễ, sau lúc chính bản vừa cài đã kích hoạt và nhận điều khiển
  // trang (clients.claim), nên trước đây trang vừa mở lần đầu cũng hiện "Có bản mới" mà bấm "Tải lại" chẳng có gì
  // để kích hoạt, trang không tải lại.
  const offer = (waiting: ServiceWorker) => {
    if (!sw.controller || waiting === sw.controller || reg?.waiting !== waiting) return
    onUpdate(() => {
      let reloaded = false
      sw.addEventListener('controllerchange', () => {
        if (reloaded) return
        reloaded = true
        location.reload()
      })
      waiting.postMessage({ type: 'skip-waiting' })
    })
  }
  const start = async () => {
    try {
      const r = await sw.register('/sw.js', { scope: '/' })
      reg = r
      if (r.waiting) offer(r.waiting)
      r.addEventListener('updatefound', () => {
        const next = r.installing
        next?.addEventListener('statechange', () => {
          if (next.state === 'installed') offer(next)
        })
      })
      // người chơi để tab mở cả ngày: quay lại tab thì hỏi server xem có bản mới không
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) void r.update().catch(() => undefined)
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
