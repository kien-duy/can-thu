// iPhone chạy bản cài lên màn hình chính (standalone, thanh trạng thái black-translucent): trang vẽ từ mép trên dưới
// tai thỏ nhưng window.innerHeight có thể ngắn hơn màn hình đúng phần tai thỏ, nên khung game bám "đáy" dừng sớm và
// lộ một dải nền ở dưới. Đo phần hụt trên chính máy đó rồi ghi vào --viewport-gap (app.css kéo khung xuống thêm).
// Máy không lỗi (Android, Safari thường, iOS đã sửa) thì phần hụt là 0: không đổi gì.

/** Phần khung nhìn hụt so với màn hình, px. Chỉ tính khi chạy như app đã cài, máy dựng đứng, hụt ít (≤ 80 px: phần
 *  tai thỏ); hụt nhiều hơn là chuyện khác (bàn phím, chia đôi màn hình) nên bỏ qua. Hàm thuần để test. */
export function viewportGap(o: { standalone: boolean; portrait: boolean; screenH: number; innerH: number }): number {
  if (!o.standalone || !o.portrait) return 0
  const gap = Math.round(o.screenH - o.innerH)
  return gap > 0 && gap <= 80 ? gap : 0
}

export function watchViewportGap() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
  const apply = () => {
    const portrait = window.innerHeight >= window.innerWidth
    // iOS: screen.height luôn là cạnh dài, kể cả khi xoay
    const screenH = Math.max(window.screen.height, window.screen.width)
    const gap = viewportGap({ standalone: standalone(), portrait, screenH, innerH: window.innerHeight })
    document.documentElement.style.setProperty('--viewport-gap', `${gap}px`)
  }
  apply()
  window.addEventListener('resize', apply)
  window.addEventListener('orientationchange', apply)
}
