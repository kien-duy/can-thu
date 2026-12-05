import { type RefObject, useEffect } from 'react'

/**
 * Hộp thoại giữ focus: mở ra thì đưa focus vào tiêu đề (h2 có tabIndex -1), Tab đi tiếp từ đó là các nút trong hộp
 * (phần trang phía sau bị `inert`, xem App.tsx). Đóng thì trả focus về nút đã mở hộp (nút nằm trong menu đã thu lại
 * thì về nút mở menu), nếu nút đó còn hiện và bấm được, và focus chưa được ai khác lấy (một bảng khác, thẻ hướng dẫn).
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
      // nút mở hộp nằm trong một menu `<details>` đã thu lại (menu "Thêm"): trả focus về nút mở menu
      const back = prev?.isConnected && prev.getClientRects().length === 0 ? (prev.closest('details:not([open])')?.querySelector('summary') ?? prev) : prev
      if (!back || back === document.body || !back.isConnected || back.closest('[inert]') || back.getClientRects().length === 0) return
      back.focus({ preventScroll: true })
    }
  }, [heading])
}
