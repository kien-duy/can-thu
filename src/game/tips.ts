/**
 * Hướng dẫn người mới (localStorage `can-thu:tips`, riêng máy này): đã được chỉ cách quăng chưa, đã mở Chuẩn bị
 * chưa, đã tắt lời nhắc dò đáy chưa, đã bấm phím tắt bao nhiêu lần. Hàm thuần ở trên để test được ngoài trình duyệt.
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
}

export const DEFAULT_TIPS: Tips = { castCoached: false, prepOpened: false, soundTipOff: false, keyUses: 0, floatCollapsed: false }

/** Câu được chừng này con thì thôi nhắc dò đáy (người chơi đã quen, nhắc nữa thành phiền). */
export const SOUND_TIP_CATCHES = 3
/** Bấm phím tắt chừng này lần thì ẩn dòng phím tắt dưới nút chính. */
export const KBD_HIDE_AFTER = 12

export function parseTips(raw: unknown): Tips {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const bool = (v: unknown) => v === true
  const n = typeof r.keyUses === 'number' && Number.isFinite(r.keyUses) ? Math.max(0, Math.floor(r.keyUses)) : 0
  return { castCoached: bool(r.castCoached), prepOpened: bool(r.prepOpened), soundTipOff: bool(r.soundTipOff), keyUses: n, floatCollapsed: bool(r.floatCollapsed) }
}

/** Có nhắc dò đáy không: chưa dò đáy ở hồ này, chưa mở Chuẩn bị lần nào, chưa tắt nhắc, chưa câu được vài con. */
export function soundTipDue(tips: Tips, sounded: boolean, caught: number): boolean {
  return !sounded && !tips.prepOpened && !tips.soundTipOff && caught < SOUND_TIP_CATCHES
}

/** Còn hiện dòng phím tắt không. */
export const showKeys = (tips: Tips) => tips.keyUses < KBD_HIDE_AFTER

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

/** Ghi một phần (bỏ qua nếu không đổi gì, để bấm phím không ghi localStorage liên tục). */
export function setTips(p: Partial<Tips>) {
  const cur = useTips.getState()
  if ((Object.keys(p) as (keyof Tips)[]).every((k) => cur[k] === p[k])) return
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
