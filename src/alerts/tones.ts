// Ba tiếng báo, khác hẳn nhau để nghe là biết không cần nhìn:
// - cá vờn mồi ("nibble"): hai tiếng "lóc tóc" trầm, ngắn, như phao gõ mặt nước. Báo "để ý đi", không gấp.
// - cá cắn ("window", lúc giật được): ba nốt chuông đi lên, to và sáng, kèm một tiếng vút. Báo "giật ngay".
// - kẻ trộm cá ("thief", mèo, cò, gấu, gấu mèo đang mò tới thùng cá): còi "ò e ò e" sóng vuông, hai nốt xen nhau
//   lên xuống, nghe như tiếng còi đuổi, không giống tiếng nước (vờn) hay tiếng chuông (cắn). Báo "ra đuổi đi".
// Chỉ là dữ liệu (nốt, thời điểm, âm lượng) để test được; alerts.ts phát bằng Web Audio.
import type { AlertKind } from './timer.worker'

export type Note = {
  /** giây, tính từ lúc phát */
  at: number
  /** độ dài, giây */
  dur: number
  /** Hz lúc bắt đầu */
  freq: number
  /** Hz lúc kết thúc (trượt cao độ); bỏ trống = giữ nguyên */
  to?: number
  /** âm lượng đỉnh, 0..1 (trước bộ nén) */
  gain: number
  type: OscillatorType
}

const NIBBLE: Note[] = [
  // "lóc": sine trầm trượt xuống, cộng một lớp tam giác mỏng cho rõ trên loa điện thoại
  { at: 0, dur: 0.09, freq: 520, to: 260, gain: 0.55, type: 'sine' },
  { at: 0, dur: 0.06, freq: 1040, to: 520, gain: 0.12, type: 'triangle' },
  { at: 0.16, dur: 0.09, freq: 470, to: 235, gain: 0.5, type: 'sine' },
  { at: 0.16, dur: 0.06, freq: 940, to: 470, gain: 0.1, type: 'triangle' },
]

const BITE: Note[] = [
  // ba nốt chuông đi lên (Mi, Sol, Đô cao), mỗi nốt sine + bồi âm tam giác một quãng tám
  { at: 0, dur: 0.18, freq: 1319, gain: 0.6, type: 'sine' },
  { at: 0, dur: 0.12, freq: 2637, gain: 0.12, type: 'triangle' },
  { at: 0.12, dur: 0.18, freq: 1568, gain: 0.6, type: 'sine' },
  { at: 0.12, dur: 0.12, freq: 3136, gain: 0.12, type: 'triangle' },
  { at: 0.24, dur: 0.42, freq: 2093, gain: 0.7, type: 'sine' },
  { at: 0.24, dur: 0.2, freq: 4186, gain: 0.14, type: 'triangle' },
  // tiếng vút ở dưới: dây căng, phao chìm
  { at: 0, dur: 0.3, freq: 300, to: 900, gain: 0.3, type: 'triangle' },
]

const THIEF: Note[] = [
  // bốn nốt sóng vuông xen nhau Fa thăng 5 / Đô thăng 5 ("ò e ò e"), nhỏ hơn tiếng cắn vì sóng vuông nghe to hơn sine
  { at: 0, dur: 0.12, freq: 740, gain: 0.32, type: 'square' },
  { at: 0.15, dur: 0.12, freq: 554, gain: 0.32, type: 'square' },
  { at: 0.3, dur: 0.12, freq: 740, gain: 0.32, type: 'square' },
  { at: 0.45, dur: 0.16, freq: 554, gain: 0.32, type: 'square' },
]

export function toneFor(kind: AlertKind): Note[] {
  return kind === 'nibble' ? NIBBLE : kind === 'thief' ? THIEF : BITE
}

/** Tổng thời gian một tiếng báo, giây. */
export function toneLength(kind: AlertKind): number {
  return Math.max(...toneFor(kind).map((n) => n.at + n.dur))
}
