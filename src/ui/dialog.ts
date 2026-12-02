import { type RefObject, useEffect } from 'react'

/**
 * Hộp thoại giữ focus: mở ra thì đưa focus vào tiêu đề (h2 có tabIndex -1), Tab đi tiếp từ đó là các nút trong hộp
 * (phần trang phía sau bị `inert`, xem App.tsx). Đóng thì trả focus về nút đã mở hộp, nếu nút đó còn hiện và bấm
 * được, và focus chưa được ai khác lấy (một bảng khác, thẻ hướng dẫn).
 */
export function useDialogFocus(heading: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // nội dung hộp đã tự đưa focus vào một chỗ bên trong (vd. Chuẩn bị mở với bài mồi chọn sẵn): để nguyên
    const box = heading.current?.closest('[role=dialog]')
    if (!box?.contains(document.activeElement)) heading.current?.focus({ preventScroll: true })
    return () => {
      const now = document.activeElement
      if (now && now !== document.body && now.isConnected) return
      if (!prev || prev === document.body || !prev.isConnected || prev.closest('[inert]') || prev.getClientRects().length === 0) return
      prev.focus({ preventScroll: true })
    }
  }, [heading])
}
