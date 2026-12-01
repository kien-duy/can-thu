import type { Creature } from '../content'
import { bottomAt, type SceneLayout, shoreX } from './crossSection'

/**
 * Sinh vật ghé qua trong mặt cắt 2D: vị trí, dáng theo tiến độ lượt ghé p (0..1) và đồng hồ vẽ t (ms). Thuần, tất
 * định; `ui/Visitor2D.tsx` chỉ vẽ. Cùng chỗ với cảnh 3D (game/visitorWhere.ts): bướm lượn quanh ngọn cần, chuồn
 * chuồn đảo quanh phao rồi đậu lên đầu phao, bói cá lơ lửng gần phao rồi lao xuống, cò lội chỗ nước nông sát bờ,
 * ếch nhảy ra lá sen, vịt bơi trên mặt hồ, trâu nai khỉ ở bờ xa, đom đóm lập loè trên mặt nước.
 *
 * Vào 25% đầu lượt, ở lại tới 80%, ra 20% cuối. Lúc ở lại, mọi con nằm trong vùng trời/nước nhìn thấy (`skyBand`):
 * dưới thẻ trạng thái, trên mặt đáy, không sang phải quá chỗ quăng xa nhất (bên phải là khung phao cận cảnh).
 * Giảm chuyển động (calm): không bay vào bay ra, chỉ hiện dần ở chỗ đứng lại rồi mờ dần; rung rinh nhỏ và chậm.
 */

export type Visual = Creature['visual']
export type Stage = 'enter' | 'stay' | 'leave'

export interface Anchors2D {
  /** ngọn cần (px) */
  tip: { x: number; y: number }
  /** phao: x, đỉnh phao (y); floating = phao đang nằm trên mặt nước */
  floatX: number
  floatTopY: number
  floating: boolean
  /** mặt nước (có sóng) tại x, px */
  surfaceAt: (x: number) => number
}

export interface Visitor2D {
  /** chỗ đặt hình (px): chân chạm đất / mặt nước với con đứng, tâm thân với con bay */
  x: number
  y: number
  /** px mỗi đơn vị vẽ */
  s: number
  /** 1 = đầu quay sang phải */
  face: 1 | -1
  /** góc cánh -1..1 (0 = cánh xếp) */
  flap: number
  /** chúc đầu xuống (độ, dương là chúc) */
  tilt: number
  /** 0..1: cò cúi mổ, nai cúi uống nước, ếch phồng mang */
  dip: number
  /** 0..1: đang ở giữa cú nhảy (ếch duỗi chân), đang chạy (khỉ) */
  hop: number
  /** 0..1: tia nước (bói cá chạm nước) */
  splash: number
  alpha: number
  stage: Stage
}

export const ENTER_END = 0.25
export const LEAVE_START = 0.8

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const clamp01 = (u: number) => clamp(u, 0, 1)
const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
type Pt = { x: number; y: number }
const mixPt = (a: Pt, b: Pt, u: number): Pt => ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) })

export function stageOf(p: number): Stage {
  return p < ENTER_END ? 'enter' : p > LEAVE_START ? 'leave' : 'stay'
}

/** Vùng trời, mặt nước nhìn thấy để con vật đứng lại (px). */
export function skyBand(l: SceneLayout): { top: number; left: number; right: number } {
  const top = Math.round(Math.max(l.waterY - 190 * l.k, l.h * 0.14))
  return { top, left: l.bankX, right: l.castFarX }
}

/** Lá sen ếch ra ngồi: sát bờ, chỗ nước nông (trên mặt nước, không chắn phao, dây). */
export function lilyPad2d(l: SceneLayout): { x: number; rx: number } {
  return { x: Math.round(l.bankX + 22 * l.k), rx: 14 * l.k }
}

/** Chỗ cò lội: nước nông chừng 12 đơn vị, sát bờ. */
export function egretSpot(l: SceneLayout): Pt {
  const x = shoreX(l, 12)
  return { x, y: bottomAt(l, x) }
}

/** Chỗ ngồi của hàng xóm ở bờ xa (phần bề ngang mặt nước tính từ mép bờ), theo thứ tự chỗ ngồi. */
export const FAR_SLOTS = [0.12, 0.3, 0.48, 0.66, 0.8] as const

/**
 * Chỗ thú đứng ở bờ xa (px): giữa mép bờ và chỗ ngồi đầu tiên của hàng xóm, tức là bên trái chỗ quăng gần nhất.
 * Không đè lên phao, dây (phao rơi ở bất cứ đâu trong tầm quăng), không nằm sau khung phao cận cảnh bên phải.
 */
export function farBankX(l: SceneLayout): number {
  return Math.round(l.bankX + (l.w - l.bankX) * (FAR_SLOTS[0] / 2))
}
/** Con nhỏ vẽ to hơn tỉ lệ thật so với người câu một chút để nhìn thấy được (bội số của k). */
export const SIZE = { butterfly: 1.4, dragonfly: 1.2, kingfisher: 1.15, frog: 1.25 } as const
/** Thú ở bờ xa vẽ nhỏ như hàng xóm câu ở bờ xa (0,55k), nhỉnh hơn một chút để nhận ra. */
export const FAR_SCALE = 0.7

/**
 * Tư thế của sinh vật ghé qua `visual` ở tiến độ p. Đom đóm không có tư thế riêng (xem fireflies2d): trả về chỗ
 * giữa đàn để gắn nhãn.
 */
export function visitor2d(visual: Visual, l: SceneLayout, p: number, t: number, a: Anchors2D, calm = false): Visitor2D {
  const { k, waterY } = l
  const band = skyBand(l)
  const stage = stageOf(p)
  const inU = calm ? 1 : ease(clamp01(p / ENTER_END))
  const outU = calm ? 0 : ease(clamp01((p - LEAVE_START) / (1 - LEAVE_START)))
  // giảm chuyển động: hiện dần, mờ dần tại chỗ
  const fade = calm ? clamp01(p / 0.08) * clamp01((1 - p) / 0.08) : 1
  const tt = calm ? t / 4 : t
  const amp = calm ? 0.3 : 1
  const base = { s: k, face: 1 as 1 | -1, flap: 0, tilt: 0, dip: 0, hop: 0, splash: 0, alpha: fade, stage }
  const flapFast = (period: number) => (calm ? 0.5 : Math.sin(t / period))
  const keepIn = (q: Pt): Pt => ({ x: clamp(q.x, band.left, Math.max(band.right, a.floatX)), y: clamp(q.y, band.top, waterY - 6 * k) })

  switch (visual) {
    case 'butterfly': {
      // lượn số 8 bên dưới ngọn cần, giữa ngọn cần và phao
      const c = keepIn({ x: Math.min(a.tip.x - 30 * k, band.right - 40 * k), y: a.tip.y + 55 * k })
      const loop = {
        x: c.x + (Math.sin(tt / 700) * 40 + Math.sin(tt / 170) * 4) * k * amp,
        y: c.y + (Math.sin(tt / 430) * 22 + Math.sin(tt / 90) * 3) * k * amp,
      }
      const from = mixPt({ x: -30 * k, y: band.top + 10 * k }, loop, inU)
      const q = mixPt(from, { x: band.right + 60 * k, y: band.top - 60 * k }, outU)
      const face = stage === 'enter' || stage === 'leave' ? 1 : Math.cos(tt / 700) >= 0 ? 1 : -1
      return { ...base, ...q, s: k * SIZE.butterfly, face, flap: flapFast(45) }
    }
    case 'dragonfly': {
      // đảo giữa vài chỗ trên phao (dừng lơ lửng, vụt sang chỗ khác), giữa lượt đậu lên đầu phao
      const anchor = a.floating ? { x: a.floatX, y: a.floatTopY } : { x: lerp(band.left, band.right, 0.6), y: waterY }
      const n = DART.length
      const kk = calm ? 0 : (t / 1600) % n
      const i = Math.floor(kk)
      const f = clamp01((kk - i - 0.7) / 0.3)
      const d0 = DART[i]!
      const d1 = DART[(i + 1) % n]!
      const hover = keepIn({ x: anchor.x + lerp(d0[0], d1[0], ease(f)) * k, y: anchor.y + lerp(d0[1], d1[1], ease(f)) * k + (calm ? 0 : Math.sin(t / 60) * 1.2 * k) })
      // giảm chuyển động: đậu yên trên phao cả lượt
      const perch = a.floating && (calm || (p > 0.45 && p < 0.62))
      const here = perch ? { x: a.floatX, y: a.floatTopY - 2 * k } : hover
      const from = mixPt({ x: anchor.x - 170 * k, y: band.top }, here, inU)
      const q = mixPt(from, { x: anchor.x + 30 * k, y: band.top - 70 * k }, outU)
      const face = perch ? -1 : f > 0 && f < 1 ? (d1[0] >= d0[0] ? 1 : -1) : -1
      return { ...base, ...q, s: k * SIZE.dragonfly, face, flap: perch ? 0 : flapFast(14) }
    }
    case 'kingfisher': {
      // lơ lửng trên chỗ gần phao, lao thẳng xuống nước rồi vọt lên
      const ax = a.floating ? a.floatX : lerp(band.left, band.right, 0.55)
      const hover = keepIn({ x: ax - 45 * k, y: waterY - 75 * k + (calm ? 0 : Math.sin(t / 300) * 2 * k) })
      let q = mixPt(mixPt({ x: band.left - 20 * k, y: band.top - 30 * k }, hover, inU), { x: band.right + 50 * k, y: band.top - 50 * k }, outU)
      let tilt = 0
      let splash = 0
      let flap = flapFast(30)
      if (!calm && p > 0.45 && p < 0.62) {
        const u = (p - 0.45) / 0.17
        const depth = hover.y - (waterY + 14 * k)
        q = { x: hover.x, y: hover.y - Math.sin(u * Math.PI) * depth }
        tilt = u < 0.5 ? 70 : -35
        flap = u < 0.5 ? 0 : flap
        splash = clamp01(1 - Math.abs(u - 0.5) / 0.25)
      }
      return { ...base, ...q, s: k * SIZE.kingfisher, face: 1, flap, tilt, splash }
    }
    case 'bird': {
      // cò sà xuống lội chỗ nước nông sát bờ, cúi mổ vài lần, rồi vỗ cánh bay đi
      const spot = egretSpot(l)
      const flying = stage !== 'stay'
      const from = mixPt({ x: band.right, y: band.top }, spot, inU)
      const q = mixPt(from, { x: band.right + 90 * k, y: band.top - 70 * k }, outU)
      const peck = flying ? 0 : clamp01(Math.sin(tt / 900) * 1.6 - 0.6)
      return { ...base, ...q, face: stage === 'enter' ? -1 : 1, flap: flying ? Math.sin(t / 160) : 0, dip: calm ? 0 : peck }
    }
    case 'duck': {
      // bơi trên mặt hồ: từ phía xa bơi vào giữa, bập bềnh, rồi bơi ra (hiện dần, mờ dần ở phía xa)
      // giữa mép bờ và chỗ quăng gần nhất: không đè lên phao
      const stay = lerp(l.bankX + 20 * k, l.castNearX, 0.5) + (calm ? 0 : Math.sin(t / 2600) * 12 * k)
      const x = lerp(lerp(band.right + 40 * k, stay, inU), band.right + 40 * k, outU)
      const alpha = fade * (calm ? 1 : clamp01(p / 0.08) * clamp01((1 - p) / 0.08))
      return { ...base, x, y: a.surfaceAt(x), face: stage === 'leave' ? 1 : -1, alpha }
    }
    case 'buffalo':
    case 'deer':
    case 'monkey': {
      // bờ xa: đi ra (từ lùm cây, hiện dần), đứng lại (nai cúi uống nước, trâu đầm mình), đi vào
      const s = k * FAR_SCALE
      const x0 = farBankX(l)
      const away = visual === 'monkey' ? -36 : 40
      const x = x0 + away * s * (1 - inU) + away * s * outU
      const y = visual === 'buffalo' ? waterY + 5 * s : waterY - 1.5 * k
      const moving = stage !== 'stay'
      const drink = visual !== 'monkey' && p > 0.35 && p < 0.75 ? 1 : 0
      const alpha = fade * (calm ? 1 : clamp01(p / 0.12) * clamp01((1 - p) / 0.12))
      const face = (stage === 'leave' ? Math.sign(away) : -Math.sign(away)) as 1 | -1
      return { ...base, s, x, y, face: stage === 'stay' ? (visual === 'monkey' ? 1 : -1) : face, dip: drink, hop: moving && !calm ? Math.abs(Math.sin(t / 110)) : 0, alpha }
    }
    case 'frog': {
      // từ bờ (cạnh ghế) nhảy ba cú xuống lá sen, ngồi phồng mang, quay đầu một cú, rồi nhảy về bờ
      const pad = lilyPad2d(l)
      const bank = { x: l.bankX - 50 * k, y: waterY - 34 * k }
      const seat = { x: pad.x, y: a.surfaceAt(pad.x) - 1.5 * k }
      const hopTo = (from: Pt, to: Pt, u: number) => {
        const n = 3
        const kk = Math.min(n - 1e-9, u * n)
        const i = Math.floor(kk)
        const f = kk - i
        const q = mixPt(from, to, (i + ease(f)) / n)
        return { q: { x: q.x, y: q.y - Math.sin(Math.PI * f) * 22 * k }, hop: Math.sin(Math.PI * f) }
      }
      if (!calm && p < ENTER_END) {
        const h = hopTo(bank, seat, p / ENTER_END)
        return { ...base, ...h.q, s: k * SIZE.frog, face: 1, hop: h.hop }
      }
      if (!calm && p > LEAVE_START) {
        const h = hopTo(seat, bank, (p - LEAVE_START) / (1 - LEAVE_START))
        return { ...base, ...h.q, s: k * SIZE.frog, face: -1, hop: h.hop }
      }
      const turnU = calm ? 0 : clamp01((p - 0.52) / 0.05)
      const face = turnU > 0.5 ? -1 : 1
      const y = seat.y - Math.sin(Math.PI * turnU) * 10 * k
      const puff = calm ? 0 : clamp01(Math.sin(t / 260) * 2 - 1)
      return { ...base, s: k * SIZE.frog, x: seat.x, y, face, hop: Math.sin(Math.PI * turnU), dip: puff }
    }
    case 'firefly': {
      const c = { x: lerp(band.left, band.right, 0.45), y: waterY - 60 * k }
      return { ...base, ...c }
    }
  }
}

/** Chuồn chuồn: các chỗ dừng (đơn vị, so với đỉnh phao). */
const DART: readonly (readonly [number, number])[] = [
  [-50, -60],
  [24, -38],
  [-16, -84],
  [42, -68],
  [0, -32],
]

/** Đom đóm: n đốm lập loè trên mặt nước gần bờ và quanh phao; alpha chung nhạt dần lúc tới, lúc đi. */
export function fireflies2d(l: SceneLayout, p: number, t: number, n: number, calm = false): { x: number; y: number; glow: number }[] {
  const { k, waterY } = l
  const band = skyBand(l)
  const fade = clamp01(p / 0.12) * clamp01((1 - p) / 0.12)
  const tt = calm ? t / 4 : t
  const left = band.left - 40 * k
  const span = Math.max(40 * k, band.right - left)
  return Array.from({ length: n }, (_, i) => {
    const u = frac(i * 0.618034 + 0.13)
    const v = frac(i * 0.414214 + 0.37)
    const x = left + span * u + Math.sin(tt / 1700 + i * 1.9) * 22 * k
    const y = waterY - 8 * k - v * 110 * k + Math.sin(tt / 1100 + i * 2.3) * 10 * k
    const glow = calm ? 0.7 : 0.25 + 0.75 * Math.abs(Math.sin(t / 700 + i * 1.3))
    return { x, y: Math.min(y, waterY - 4 * k), glow: glow * fade }
  })
}

const frac = (v: number) => v - Math.floor(v)
