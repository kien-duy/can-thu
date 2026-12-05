import { useEffect } from 'react'
import { lookingAway, useGame } from '../game/store'
import { localHour } from '../sim/world'
import { noteKeyUse } from '../game/tips'
import { seatWalkBusy, useSeatWalk } from '../game/seatWalk'
import { CHARGE_FULL_MS, MIN_POWER } from '../sim/game'

/** Một nút hành động chính, cùng nghĩa cho chuột, chạm và phím Space. */
export function primaryDown() {
  // đang ôm đồ đi đổi chỗ (cảnh 3D): nút chính, phím Space chỉ để tới nơi ngay, không quăng
  if (seatWalkBusy()) return useSeatWalk.getState().skip()
  const { game, dispatch } = useGame.getState()
  const t = Date.now()
  switch (game.phase) {
    case 'ready':
      return dispatch({ type: 'charge', t })
    case 'sinking':
    case 'waiting':
      return dispatch({ type: 'strike', t })
    case 'fighting':
      return dispatch({ type: 'reel', t, on: true })
    case 'landable':
      return dispatch({ type: 'net', t })
    case 'result':
      return dispatch({ type: 'reset', t })
  }
}

export function primaryUp() {
  const { game, dispatch } = useGame.getState()
  const t = Date.now()
  if (game.phase === 'charging') dispatch({ type: 'release', t, hour: localHour(t) })
  if (game.phase === 'fighting' || game.phase === 'landable') dispatch({ type: 'reel', t, on: false })
}

/** Lực quăng khi bấm nút chính một lần không giữ (trình đọc màn hình, switch access) mà không có ổ mồi để nhắm. */
export const TAP_POWER = 0.6

/**
 * Bấm nút chính một lần, không có lúc giữ hay nhả (trình đọc màn hình, switch access gửi `click` trần): quăng ngay với
 * lực `power` (vạch ổ mồi nếu có, xem ui/Hud.tsx usePrimaryPress), trong trận kéo thì bật/tắt ghì; pha khác như một
 * lần bấm-nhả.
 */
export function primaryTap(power = TAP_POWER) {
  if (seatWalkBusy()) return useSeatWalk.getState().skip()
  const { game, dispatch } = useGame.getState()
  const t = Date.now()
  switch (game.phase) {
    case 'ready': {
      // coi như đã giữ nút đủ lâu để ra đúng lực đó rồi mới nhả
      const p = Math.min(1, Math.max(MIN_POWER, power))
      dispatch({ type: 'charge', t: t - Math.round(p * CHARGE_FULL_MS) })
      // nhả đúng mốc `t`, không đọc lại đồng hồ: lượt `charge` có thể tốn vài trăm ms (mở khoá âm thanh) làm lệch lực
      return useGame.getState().dispatch({ type: 'release', t, hour: localHour(t) })
    }
    case 'fighting':
      return dispatch({ type: 'reel', t, on: !game.reeling })
    default:
      primaryDown()
      primaryUp()
  }
}

/** Dòng cá: nghiêng cần sang trái (-1), phải (1) hoặc về thẳng (0). Ngoài trận kéo thì không có tác dụng. */
export function steer(side: -1 | 0 | 1) {
  useGame.getState().dispatch({ type: 'steer', t: Date.now(), side })
}

const STEER_KEYS: Record<string, -1 | 1> = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 }

/** Phần tử tự xử lý Space (bấm nút, mở menu, chọn ô): Space ở đó là của phần tử, không phải phím game. */
const INTERACTIVE = 'button, a[href], summary, select, input, textarea, [role=button], [role=radio], [role=checkbox], [role=tab], [role=switch], [contenteditable]:not([contenteditable=false])'

/**
 * Phím game (Space, E, A/D) chỉ có tác dụng khi không có bảng, tờ "Hết ca" hay màn chọn chỗ nào đang mở: phím bấm
 * trong một bảng là của bảng, không được quăng hay giật cần ở phía sau.
 */
export function overlayOpen(s = useGame.getState()): boolean {
  return !s.booted || !s.session || s.shiftOver || s.panel !== null
}

/**
 * Space là phím game khi focus không nằm trên một nút hay ô nhập (body, cảnh 3D, thẻ hướng dẫn...), hoặc nằm đúng
 * trên nút chính của game. Focus trên nút khác (vd. "Sổ tay") thì Space bấm nút đó như mọi trang web.
 */
export function spaceIsGameKey(target: EventTarget | null): boolean {
  // không dùng instanceof Element: phần tử trong cửa sổ nổi (ui/PipView.tsx) thuộc một window khác
  const el = target as Element | null
  if (!el || typeof el.closest !== 'function') return true
  if (el.closest('[data-testid=primary]')) return true
  return !el.closest(INTERACTIVE)
}

export function useKeyboard() {
  useEffect(() => bindGameKeys(window), [])
}

/**
 * Gắn phím game (Space, A/D, E, Q, Esc) lên một cửa sổ; trả về hàm gỡ. Trang chính gọi qua useKeyboard. Cửa sổ nổi
 * (`pip`) gọi riêng cho cửa sổ của nó: ở đó bảng đang mở trong trang chính không chặn phím (cửa sổ nổi không bị bảng
 * che), và Esc không đóng bảng của trang chính.
 */
export function bindGameKeys(win: Window, { pip = false }: { pip?: boolean } = {}): () => void {
  const isTyping = (e: KeyboardEvent) => {
    const tag = (e.target as Element | null)?.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA'
  }
  const blocked = () => {
    if (!pip) return overlayOpen()
    const s = useGame.getState()
    return !s.booted || !s.session || s.shiftOver
  }
  // các phím dòng đang giữ, phím bấm sau cùng thắng; nhả ra thì quay về phím còn giữ, hoặc về thẳng
  const held: (-1 | 1)[] = []
  const steerHeld = () => steer(held[held.length - 1] ?? 0)
  // lần bấm Space đang giữ có phải phím game không: nhả Space chỉ thả cần khi lúc bấm là phím game (bấm trên nút
  // "Sổ tay" rồi nhả thì không thả cần; giữ Space quăng rồi focus chuyển sang nút khác thì vẫn thả cần như thường)
  let spaceGame = false
  const down = (e: KeyboardEvent) => {
    if (isTyping(e)) return
    if (e.code === 'Escape') {
      if (pip) return
      useSeatWalk.getState().skip() // đang đi đổi chỗ thì tới nơi ngay
      // đóng bảng trên cùng (bảng mở chồng thì về bảng dưới)
      useGame.getState().closePanel()
      return
    }
    if (e.repeat) {
      // giữ Space để quăng: chặn cuộn trang ở các lần lặp phím
      if (e.code === 'Space' && spaceGame) e.preventDefault()
      return
    }
    // Q: đuổi kẻ trộm cá (sim/thieves.ts). Chạy cả khi đang mở bảng (thanh hành động bị inert, nút không bấm được)
    // và trong trận kéo; không đụng Space, A/D, E
    if (e.code === 'KeyQ') {
      const s = useGame.getState()
      if (s.booted && s.session && !s.shiftOver && s.chaseThief()) {
        noteKeyUse()
        e.preventDefault()
      }
      return
    }
    if (blocked()) return
    // đếm phím tắt đã dùng: quen tay rồi thì dòng phím tắt dưới nút chính tự ẩn
    const side = STEER_KEYS[e.code]
    if (side) {
      noteKeyUse()
      const phase = useGame.getState().game.phase
      if (phase === 'fighting' || phase === 'landable') e.preventDefault()
      held.push(side)
      steerHeld()
    }
    if (e.code === 'Space' && spaceIsGameKey(e.target)) {
      noteKeyUse()
      e.preventDefault() // kể cả trên nút chính: trình duyệt không bấm thêm nút một lần nữa
      spaceGame = true
      primaryDown()
    }
    // C: cắt dây khi mắc phải cá sấu (sim/caiman.ts); Space vẫn là ghì
    if (e.code === 'KeyC' && useGame.getState().game.fight?.hookedCaiman) {
      noteKeyUse()
      e.preventDefault()
      useGame.getState().dispatch({ type: 'cut', t: Date.now() })
    }
    if (e.code === 'KeyE') {
      noteKeyUse()
      if (useGame.getState().game.phase === 'landable') primaryDown()
    }
  }
  const up = (e: KeyboardEvent) => {
    if (e.code === 'Space' && spaceGame) {
      spaceGame = false
      e.preventDefault()
      primaryUp()
    }
    const side = STEER_KEYS[e.code]
    if (side) {
      const i = held.lastIndexOf(side)
      if (i >= 0) held.splice(i, 1)
      steerHeld()
    }
  }
  // rời cửa sổ giữa chừng thì không nhận được keyup: coi như buông hết phím dòng
  const blur = () => {
    if (held.length === 0) return
    held.length = 0
    steer(0)
  }
  win.addEventListener('keydown', down)
  win.addEventListener('keyup', up)
  win.addEventListener('blur', blur)
  return () => {
    win.removeEventListener('keydown', down)
    win.removeEventListener('keyup', up)
    win.removeEventListener('blur', blur)
  }
}

/**
 * Vòng lặp: requestAnimationFrame khi tab đang hiện; interval thưa khi ẩn để pha vẫn tiến (cá bỏ đi, v.v.). Tab ẩn mà
 * cửa sổ nổi đang mở thì cửa sổ nổi chạy vòng lặp của nó (ui/PipView.tsx), interval ở đây không tick nữa.
 */
export function useGameLoop() {
  useEffect(() => {
    let raf = 0
    const frame = () => {
      useGame.getState().tick(Date.now())
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const slow = setInterval(() => {
      if (lookingAway()) useGame.getState().tick(Date.now(), true)
    }, 1000)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(slow)
    }
  }, [])
}
