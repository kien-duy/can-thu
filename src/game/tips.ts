/**
 * Hướng dẫn người mới (localStorage `can-thu:tips`, riêng máy này): đã được chỉ cách quăng chưa, đã mở Chuẩn bị
 * chưa, đã tắt lời nhắc dò đáy chưa, đã bấm phím tắt bao nhiêu lần, đã vào bao nhiêu ca và kéo bao nhiêu trận
 * (để thôi hiện chữ hướng dẫn khi đã quen). Hàm thuần ở trên để test được ngoài trình duyệt.
 */
import { create } from 'zustand'

export interface Tips {
  /** đã quăng thành công sau lần đầu thả vội (hết hiện hình hướng dẫn giữ nút) */
  castCoached: boolean
  /** đã mở Chuẩn bị ít nhất một lần */
  prepOpened: boolean
  /** người chơi bấm tắt lời nhắc dò đáy */
  soundTipOff: boolean
  /** số lần bấm phím tắt (Space, A/D, E); đủ KBD_HIDE_AFTER thì thôi hiện dòng phím tắt */
  keyUses: number
  /** khung phao thu nhỏ (chỉ có nút thu gọn trên điện thoại) */
  floatCollapsed: boolean
  /** số ca đã vào trên máy này (tính lúc bắt đầu ca, ca đang câu cũng tính) */
  shifts: number
  /** số trận kéo cá đã bắt đầu (tính lúc cá cắn câu, trận đang kéo cũng tính) */
  fights: number
  /** đã gợi ý cửa sổ nổi (một lần, chỉ trên máy có Document Picture-in-Picture) */
  pipTipped: boolean
  /**
   * Đồ trang trí đã có lúc người chơi xem tab Trang trí lần gần nhất: món có thêm sau đó (vd. thành tích tặng) thì
   * nút Cửa hàng có chấm "mới". null = chưa ghi lần nào (máy mới, bản lưu cũ): lấy đồ đang có làm mốc, không báo.
   */
  looksSeen: string[] | null
  /** khách đã bấm "Không hỏi lại" ở lời mời liên kết Google: không bao giờ mời nữa trên máy này */
  linkPromptOff: boolean
}

export const DEFAULT_TIPS: Tips = { castCoached: false, prepOpened: false, soundTipOff: false, keyUses: 0, floatCollapsed: false, shifts: 0, fights: 0, pipTipped: false, looksSeen: null, linkPromptOff: false }

/** Câu được chừng này con thì thôi nhắc dò đáy (người chơi đã quen, nhắc nữa thành phiền). */
export const SOUND_TIP_CATCHES = 3
/** Bấm phím tắt chừng này lần thì ẩn dòng phím tắt dưới nút chính. */
export const KBD_HIDE_AFTER = 12
/** Lời hướng dẫn dòng cần bằng chữ trong trận kéo chỉ hiện ở chừng này trận đầu, sau đó chỉ còn tín hiệu hình. */
export const FIGHT_TEXT_FIGHTS = 2
/** Đếm tới đây thì thôi (đủ để mọi ngưỡng ở trên đã qua, khỏi ghi localStorage mãi). */
const COUNT_CAP = 99

export function parseTips(raw: unknown): Tips {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const bool = (v: unknown) => v === true
  const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0)
  return {
    castCoached: bool(r.castCoached),
    prepOpened: bool(r.prepOpened),
    soundTipOff: bool(r.soundTipOff),
    keyUses: count(r.keyUses),
    floatCollapsed: bool(r.floatCollapsed),
    shifts: count(r.shifts),
    fights: count(r.fights),
    pipTipped: bool(r.pipTipped),
    looksSeen: Array.isArray(r.looksSeen) ? r.looksSeen.filter((x): x is string => typeof x === 'string') : null,
    linkPromptOff: bool(r.linkPromptOff),
  }
}

/** Đồ trang trí mới có từ lần xem tab Trang trí gần nhất (chấm "mới" trên nút Cửa hàng). */
export function newLooks(owned: readonly string[], seen: readonly string[] | null): string[] {
  return seen ? owned.filter((id) => !seen.includes(id)) : []
}

/**
 * Có mời khách liên kết Google không: chỉ khi server bật Google, người chơi là khách, đã xong ít nhất một ca và có
 * tiến độ thật (điểm kinh nghiệm > 0: đã câu được cá), và chưa bấm "Không hỏi lại".
 */
export function linkPromptDue(a: { guest: boolean; google: boolean; shifts: number; xp: number; off: boolean }): boolean {
  return a.guest && a.google && !a.off && a.shifts >= 1 && a.xp > 0
}

/** Có nhắc dò đáy không: chưa dò đáy ở hồ này, chưa mở Chuẩn bị lần nào, chưa tắt nhắc, chưa câu được vài con. */
export function soundTipDue(tips: Tips, sounded: boolean, caught: number): boolean {
  return !sounded && !tips.prepOpened && !tips.soundTipOff && caught < SOUND_TIP_CATCHES
}

/** Còn hiện dòng phím tắt không: chỉ trong ca đầu tiên, và thôi sớm hơn nếu đã bấm phím đủ KBD_HIDE_AFTER lần. */
export const showKeys = (tips: Tips) => tips.keyUses < KBD_HIDE_AFTER && tips.shifts <= 1

/** Trận kéo đang diễn ra còn hiện lời hướng dẫn bằng chữ không (trong FIGHT_TEXT_FIGHTS trận đầu). */
export const showFightText = (tips: Tips) => tips.fights <= FIGHT_TEXT_FIGHTS

/** Cộng một vào bộ đếm ca hoặc trận (dừng ở COUNT_CAP). */
export const bump = (tips: Tips, k: 'shifts' | 'fights'): Tips => (tips[k] >= COUNT_CAP ? tips : { ...tips, [k]: tips[k] + 1 })

const KEY = 'can-thu:tips'

function load(): Tips {
  try {
    const raw = localStorage.getItem(KEY)
    return parseTips(raw ? JSON.parse(raw) : undefined)
  } catch {
    return DEFAULT_TIPS
  }
}

export const useTips = create<Tips>(() => load())

const same = (a: unknown, b: unknown) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]))

/** Ghi một phần (bỏ qua nếu không đổi gì, để bấm phím không ghi localStorage liên tục). */
export function setTips(p: Partial<Tips>) {
  const cur = useTips.getState()
  if ((Object.keys(p) as (keyof Tips)[]).every((k) => same(cur[k], p[k]))) return
  const next = { ...cur, ...p }
  useTips.setState(next)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* chế độ riêng tư: chỉ nhớ trong phiên */
  }
}

/** Đếm một lần bấm phím tắt (dừng đếm khi đã đủ để ẩn). */
export function noteKeyUse() {
  const n = useTips.getState().keyUses
  if (n < KBD_HIDE_AFTER) setTips({ keyUses: n + 1 })
}

/** Vừa vào một ca mới (không tính lúc tải lại trang giữa ca). */
export function noteShiftStart() {
  setTips({ shifts: bump(useTips.getState(), 'shifts').shifts })
}

/** Cá vừa cắn câu, bắt đầu một trận kéo. */
export function noteFightStart() {
  setTips({ fights: bump(useTips.getState(), 'fights').fights })
}
