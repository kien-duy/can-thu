import { roundsOf, signalDir, type SpeciesBitePlan } from '../sim/bite'
import { type FightState, isSurging } from '../sim/fight'
import type { Phase, Result } from '../sim/game'
import { createRng } from '../sim/rng'
import { GEAR } from '../content'
import type { Weather, WeatherKind } from '../data/types'

/**
 * Mặt cắt 2D: phần toán vị trí, thuần theo thời gian. Không đọc đồng hồ, không đụng DOM; `CrossSection.tsx` chỉ vẽ.
 *
 * Nước đục: bóng cá chỉ là một khối tối mờ, cùng một hình cho mọi loài. Cỡ bóng lấy từ seed trong một khoảng nhỏ
 * chung (GENERIC_SIZE), không bao giờ theo loài hay cân nặng thật, để nhìn bóng không đoán được cá gì.
 *
 * Bóng cá cắn câu đi theo đúng kế hoạch cắn của sim (bite.ts): tới lúc rỉa thì bơi lại mồi, mỗi nhịp phao giật
 * (`twitches`) là một lần đớp, tới cửa sổ giật thì ngậm mồi, lỡ cửa sổ thì lùi ra lượn vòng chờ đợt sau,
 * hết đợt thì bỏ đi. Kế hoạch rỗng (mồi rã, không có cá) thì không có bóng nào tới.
 * Bóng cá lượn ngoài (ambient) chỉ để trang trí: tính từ seed và thời gian, không ảnh hưởng gì tới sim.
 */

/** Chiều cao gốc của cảnh; mọi khoảng cách "đơn vị" bên dưới nhân với k = cao thật / WORLD_H. */
export const WORLD_H = 600

/** Khoảng cỡ chung của mọi bóng cá (bội số của cỡ gốc). Hẹp có chủ ý: không dùng cỡ bóng để đoán loài. */
export const GENERIC_SIZE = [0.85, 1.15] as const

export interface SceneLayout {
  w: number
  h: number
  /** px trên mỗi đơn vị gốc */
  k: number
  waterY: number
  /** mép bờ ở mặt nước */
  bankX: number
  floatX: number
  /** đáy sâu nhất (vùng phẳng ngoài xa) */
  bottomY: number
  /** chỗ hông người câu ngồi */
  seatX: number
  seatY: number
  /**
   * Chỗ phao rơi khi quăng nhẹ nhất (castNearX) và quăng hết sức (castFarX): xem `castReach`. Gần thì vẫn đủ sâu
   * cho chì, lưỡi và bóng cá; xa thì không chui dưới khung phao cận cảnh sát mép phải.
   */
  castNearX: number
  castFarX: number
}

/**
 * Bố cục theo khung thật: bờ bên trái, phao ở giữa-phải (khung phao cận cảnh nằm sát mép phải).
 * Khung dọc (điện thoại cầm dọc): tỉ lệ theo bề ngang để người câu không chiếm nửa màn hình, mặt nước cao hơn
 * (dưới thẻ trạng thái, trên thanh hành động) và phao lùi vào giữa, không nằm dưới khung phao cận cảnh.
 */
export interface LayoutOptions {
  /** đáy chỗ đang ngồi so với đáy chuẩn của hồ (chỗ sâu thì đáy vẽ thấp hơn, chỗ nông thì cao hơn) */
  depthRatio?: number
  /**
   * Khung ngang: mép dưới thẻ trạng thái (px tính từ đỉnh cảnh) nếu thẻ nằm phía trên người câu. Mặt nước hạ xuống
   * vừa đủ để đỉnh ô che (cao nhất trong cảnh người câu, khoảng 186 đơn vị trên mặt nước) không nằm sau thẻ.
   */
  topClear?: number
}

/** Đỉnh ô che (đồ trang trí) cao hơn mặt nước bao nhiêu đơn vị; chừa thêm vài đơn vị cho viền. */
export const ANGLER_TOP = 190

export function sceneLayout(w: number, h: number, o: LayoutOptions = {}): SceneLayout {
  const portrait = w < h
  const k = portrait ? Math.min(h / WORLD_H, w / 430) : h / WORLD_H
  let waterY = Math.round(h * (portrait ? 0.42 : 0.47))
  if (!portrait && o.topClear && o.topClear > 0) waterY = Math.min(Math.round(h * 0.6), Math.max(waterY, Math.round(o.topClear + 6 + ANGLER_TOP * k)))
  const bankX = Math.round(Math.min(Math.max(w * 0.2, 150 * k), 300 * k))
  const floatX = Math.round(bankX + (w - bankX) * (portrait ? 0.42 : 0.6))
  const bottom0 = Math.round(h * (portrait ? 0.72 : 0.78))
  const r = Math.min(1.35, Math.max(0.6, o.depthRatio ?? 1))
  const bottomY = Math.round(Math.min(h * 0.94, waterY + (bottom0 - waterY) * r))
  const base = { w, h, k, waterY, bankX, floatX, bottomY, seatX: bankX - 70 * k, seatY: waterY - 58 * k, castNearX: floatX, castFarX: floatX }
  const waterW = w - bankX
  // gần: đủ sâu chừng 90 đơn vị (hoặc 60% đáy nếu đáy nông hơn); xa: khung phao cận cảnh rộng tới ~90 px (dọc), ~120 px (ngang) cộng lề
  const castNearX = Math.round(Math.max(bankX + waterW * 0.15, shoreX(base, Math.min(90, ((bottomY - waterY) / k) * 0.6))))
  const castFarX = Math.round(Math.max(castNearX + 40 * k, Math.min(bankX + waterW * (portrait ? 0.58 : 0.7), w - (portrait ? 110 : 160))))
  return { ...base, castNearX, castFarX }
}

/** Độ sâu đáy tại x: dốc từ mép bờ xuống, ra xa thì phẳng, gợn nhẹ. */
export function bottomAt(l: SceneLayout, x: number): number {
  if (x <= l.bankX) return l.waterY
  const slope = Math.min(1, (x - l.bankX) / ((l.floatX - l.bankX) * 0.7))
  const s = slope * slope * (3 - 2 * slope)
  return l.waterY + (l.bottomY - l.waterY) * s + Math.sin(x / (90 * l.k)) * 5 * l.k * s
}

/** x nhỏ nhất (px) mà đáy đã sâu ít nhất `units` đơn vị dưới mặt nước: mép nước "bơi được" sát bờ. Không có thì w. */
export function shoreX(l: SceneLayout, units: number): number {
  let memo = shoreMemo.get(l)
  if (!memo) shoreMemo.set(l, (memo = new Map()))
  const hit = memo.get(units)
  if (hit !== undefined) return hit
  const need = units * l.k
  let x = l.bankX
  while (x < l.w && bottomAt(l, x) - l.waterY < need) x += 1
  memo.set(units, x)
  return x
}
// bố cục chỉ đổi khi khung đổi cỡ: nhớ kết quả theo từng bố cục (mỗi khung hình có vài bóng cá lượn hỏi lại)
const shoreMemo = new WeakMap<SceneLayout, Map<number, number>>()

/** Một hình bóng cá chung cho mọi loài: mõm ở gốc toạ độ, quay sang phải (thân, đuôi về phía x âm). */
export const FISH_PATH = 'M0,0 C-6,-9 -30,-12 -46,-4 L-60,-11 L-56,0 L-60,11 L-46,4 C-30,12 -6,9 0,0 Z'
/** Các điểm viền của FISH_PATH (đơn vị gốc), để kiểm bóng cá có nằm gọn trong nước không. */
export const FISH_OUTLINE: readonly (readonly [number, number])[] = [
  [0, 0],
  [-8, -6],
  [-8, 6],
  [-20, -9.5],
  [-20, 9.5],
  [-34, -8.5],
  [-34, 8.5],
  [-46, -4],
  [-46, 4],
  [-56, 0],
  [-60, -11],
  [-60, 11],
]
/** Bóng cá lượn vẽ nhỏ hơn bóng cá cắn câu chút ít. */
export const AMBIENT_SCALE = 0.9

/** Các điểm viền của bóng cá tại pose (px), với `scale` là px trên đơn vị gốc của hình (k, hay k × AMBIENT_SCALE). */
export function fishOutline(p: Pick<ShadowPose, 'x' | 'y' | 'heading' | 'facing' | 'size'>, scale: number): { x: number; y: number }[] {
  const s = p.size * scale
  const f = facingOf(p)
  return FISH_OUTLINE.map(([u, v]) => ({ x: p.x + u * s * f, y: p.y + v * s }))
}

/** Hướng mặt đang vẽ (−1..1): lúc quay đầu đi qua 0 (nhìn ngang thấy cá mỏng lại) thay vì lật ngay. */
export function facingOf(p: Pick<ShadowPose, 'heading' | 'facing'>): number {
  return p.facing ?? p.heading
}

/** Hướng mặt (−1..1) theo vận tốc ngang v (đã chia cho tốc độ lớn nhất): quay đầu êm trong khoảng |v| < 1/TURN_SHARPNESS. */
export const TURN_SHARPNESS = 6
const facingFrom = (v: number, sharp = TURN_SHARPNESS) => clamp(v * sharp, -1, 1)
const headingOf = (f: number): -1 | 1 => (f >= 0 ? 1 : -1)

/** Phải dịch bóng cá nhiều thì cá quay chéo dần về phía người xem (bóng ngắn lại), ngắn nhất tới chừng này. */
export const FORESHORTEN_MIN = 0.15

/**
 * Giữ cả thân bóng cá trong nước: không lấn vào vách bờ, không lấn xuống đáy, không nhô khỏi mặt.
 * Đường bơi đã tránh bờ sẵn nên thường không phải làm gì. Không vừa thì dịch ít nhất có thể (đẩy ra phía hồ, nâng lên
 * hay hạ xuống); phải dịch nhiều (đuôi quay vào vách bờ dốc) thì cá quay chéo về phía người xem (|facing| nhỏ lại) để đỡ
 * phải dịch. Mọi bước đều liền mạch theo p và không bao giờ lật hướng cá: đầu vào trôi đều thì bóng trôi đều.
 * (Trước đây khi phải dịch nhiều thì lật cá quay mặt vào bờ; quyết định lật/không lật đổi qua lại từng khung nên bóng nháy.)
 * floorSlack (đơn vị): cho bụng cá chạm sát đáy chừng ấy (cá rỉa mồi nằm đáy), lớp nước cắt theo đáy che phần đó.
 */
export function keepInWater(l: SceneLayout, p: ShadowPose, scale: number, floorSlack = 0): ShadowPose {
  const f = facingOf(p)
  const full = fitFacing(l, p, f, scale, floorSlack)
  const moved = (Math.abs(full.x - p.x) + Math.abs(full.y - p.y)) / l.k
  if (moved <= 3) return full
  // dịch 3 đơn vị trở xuống: giữ nguyên dáng; hơn nữa thì quay chéo dần, dịch 83 đơn vị thì chéo hết cỡ
  const m0 = Math.abs(f)
  const m = Math.max(Math.min(m0, FORESHORTEN_MIN), m0 * clamp(1 - (moved - 3) / 80, 0, 1))
  const g = (f > 0 || (f === 0 && p.heading === 1) ? 1 : -1) * m
  return fitFacing(l, { ...p, facing: g }, g, scale, floorSlack)
}

/** Khoảng y mõm cá được nằm khi mõm ở x với hướng mặt f (lo > hi: không có chỗ). */
function bandAt(l: SceneLayout, x: number, f: number, s: number, floorSlack: number) {
  const top = l.waterY + 5 * l.k
  let lo = -Infinity
  let hi = Infinity
  for (const [u, v] of FISH_OUTLINE) {
    lo = Math.max(lo, top - v * s)
    hi = Math.min(hi, bottomAt(l, x + u * s * f) + (floorSlack - 2) * l.k - v * s)
  }
  return { lo, hi }
}

const backOf = (f: number, s: number) => Math.min(...FISH_OUTLINE.map(([u]) => u * s * f))

function fitFacing(l: SceneLayout, p: ShadowPose, f: number, scale: number, floorSlack: number): ShadowPose {
  const s = p.size * scale
  const band = (x: number) => bandAt(l, x, f, s, floorSlack)
  const place = (x: number, b: { lo: number; hi: number }) => (x === p.x && p.y >= b.lo && p.y <= b.hi ? p : { ...p, x, y: Math.min(b.hi, Math.max(b.lo, p.y)) })
  const x0 = Math.max(p.x, l.bankX + 4 * l.k - backOf(f, s))
  const b0 = band(x0)
  if (b0.lo <= b0.hi) return place(x0, b0)
  // dò ra xa từng bước, rồi chia đôi tìm x gần nhất có chỗ: kết quả đổi liền mạch theo p.x, không nhảy từng bước 4k
  let bad = x0
  for (let i = 1; i <= 120; i++) {
    const x = x0 + 4 * l.k * i
    const b = band(x)
    if (b.lo > b.hi) {
      bad = x
      continue
    }
    let good = x
    for (let j = 0; j < 14; j++) {
      const mid = (bad + good) / 2
      if (band(mid).lo <= band(mid).hi) good = mid
      else bad = mid
    }
    return place(good, band(good))
  }
  return { ...p, x: x0 + 480 * l.k }
}

// ---------------------------------------------------------------- tầm quăng: mét → px

/**
 * Tầm quăng trên mặt cắt. Sim cho khoảng cách phao rơi (cast.distanceM = dMin + (dMax − dMin + thưởng cần) × lực);
 * mặt cắt đặt dMin ở castNearX và dMax + thưởng tầm quăng lớn nhất trong các cần (CAST_SCALE_BONUS_M) ở castFarX:
 * thang mét chung cho mọi cần, nên quăng nhẹ rơi gần bờ, quăng hết sức rơi xa, và cần carbon, cần cứng quăng hết sức
 * rơi xa hơn cần tre (chỉ cần quăng xa nhất mới tới castFarX). Dưới dMin (cá bị kéo vào gần) thì từ castNearX lùi dần
 * về mép bờ (0 m); quá tầm (cá lấy dây) thì ra xa tiếp cùng tỉ lệ, tới sát mép phải.
 */
export const CAST_SCALE_BONUS_M = Math.max(0, ...GEAR.rods.map((r) => r.castBonusM))


export interface CastReach {
  minM: number
  maxM: number
  /** px ở 0 m (sát mép bờ) */
  edgeX: number
  nearX: number
  farX: number
  /** px xa nhất cá có thể ra */
  limitX: number
}

/** Thang mét của mặt cắt cho một địa điểm (castDistanceM = [dMin, dMax]): dMin ở castNearX, dMax + CAST_SCALE_BONUS_M ở castFarX. */
export function castReachAt(l: SceneLayout, castDistanceM: readonly [number, number]): CastReach {
  return castReach(l, castDistanceM[0], castDistanceM[1] + CAST_SCALE_BONUS_M)
}

export function castReach(l: SceneLayout, minM: number, maxM: number): CastReach {
  return { minM, maxM: Math.max(maxM, minM + 0.1), edgeX: l.bankX + 8 * l.k, nearX: l.castNearX, farX: l.castFarX, limitX: l.w - 12 * l.k }
}

/** Vị trí ngang (px) của một khoảng cách tính từ bờ (m). Tăng dần theo m, liền mạch. */
export function xAtMetres(r: CastReach, m: number): number {
  if (m <= r.minM) return lerp(r.edgeX, r.nearX, clamp(m / Math.max(0.1, r.minM), 0, 1))
  return Math.min(r.limitX, r.nearX + ((m - r.minM) / (r.maxM - r.minM)) * (r.farX - r.nearX))
}

/** Phao bay từ ngọn cần ra chỗ rơi trong ngần này (ms); sim coi phao đã xuống nước từ lúc thả nút, nên ngắn. */
export const CAST_FLIGHT_MS = 380

/** Thời gian bay của phao cho một lượt quăng: không quá 30% thời gian chìm (?fast=1 chìm nhanh). */
export function castFlightMs(cast: { at: number; settledAt: number }): number {
  return Math.max(0, Math.min(CAST_FLIGHT_MS, 0.3 * (cast.settledAt - cast.at)))
}

/** Phao đang bay: x đều theo u (0..1), y theo đường parabol vồng lên trên đường nối ngọn cần với chỗ rơi. */
export function castFlight(from: { x: number; y: number }, to: { x: number; y: number }, u: number, k: number): { x: number; y: number } {
  const v = clamp(u, 0, 1)
  const arc = (30 + 0.18 * (Math.abs(to.x - from.x) / k)) * k
  return { x: lerp(from.x, to.x, v), y: lerp(from.y, to.y, v) - 4 * arc * v * (1 - v) }
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/** Cỡ chung lấy từ một số nguyên: đều trong GENERIC_SIZE. */
export function genericSize(seed: number): number {
  const r = createRng(seed ^ 0x2c1b3c6d)()
  return lerp(GENERIC_SIZE[0], GENERIC_SIZE[1], r)
}

// ---------------------------------------------------------------- bóng cá cắn câu

/** Cỡ bóng của con cá trong lượt câu này: theo lúc quăng, không theo loài hay cân nặng. Cá dính câu giữ nguyên cỡ đó. */
export function shadowSize(plan: Pick<SpeciesBitePlan, 'castAt'>): number {
  return genericSize(Math.floor(plan.castAt))
}

export type BiteShadowState = 'approach' | 'nibble' | 'take' | 'circle' | 'leave'

/** Bóng cá cắn câu quay đầu trong ngần này (ms) khi đổi hướng giữa các pha. */
export const TURN_MS = 450

export const BITE_SHADOW = {
  /** bơi từ chỗ đục ra tới mồi trong ngần này (ms), ngắn lại nếu khoảng nghỉ giữa hai đợt ngắn */
  approachMs: 6_000,
  /** mõm cách mồi bao nhiêu đơn vị lúc lượn quanh rỉa */
  hoverDx: 34,
  /** cá còn ngậm mồi sau khi cửa sổ giật đóng, khớp với lúc phao trả về nấc cũ (bite.ts: floatOffset) */
  holdMs: 1_200,
  /** lùi ra trong ngần này rồi lượn vòng */
  backOffMs: 1_500,
  circleRx: 120,
  circleRy: 34,
  circleMs: 7_000,
  leaveMs: 3_500,
  /** chỗ bóng hiện ra từ nước đục, tính từ mồi */
  farDx: 420,
} as const

export interface ShadowPose {
  /** px, vị trí mõm cá */
  x: number
  y: number
  /** 1 = quay mặt sang phải (ra hồ), -1 = quay vào bờ */
  heading: -1 | 1
  /**
   * Hướng mặt liền mạch (−1..1, cùng dấu với heading) lúc đang quay đầu: bóng hẹp dần qua 0 rồi nở ra phía kia,
   * thay vì lật ngay một khung hình (thân cá nhảy cả một thân sang bên kia mõm). Không có thì bằng heading.
   */
  facing?: number
  /** 0..1 */
  alpha: number
  /** bội số cỡ gốc, luôn trong GENERIC_SIZE (cá dính câu đổi chút theo hướng chạy) */
  size: number
  /** nhịp vẫy đuôi, 0 = đứng yên, 1 = vẫy mạnh */
  beat: number
}

export interface BiteShadow extends ShadowPose {
  state: BiteShadowState
  /** đợt rỉa thứ mấy (0 = đợt đầu) */
  round: number
  /** 0..1: mõm đang đớp mồi tới đâu (khớp nhịp phao giật) */
  peck: number
}

/** Lực đớp tại t: 0 khi không có nhịp phao nào, lên 1 giữa nhịp. Cùng công thức hình sin với floatOffset. */
export function peckAt(plan: SpeciesBitePlan, t: number): number {
  let p = 0
  for (const w of plan.twitches) {
    const x = (t - w.at) / w.durMs
    if (x > 0 && x < 1) p = Math.max(p, Math.sin(Math.PI * x))
  }
  return p
}

function circlePoint(t: number, start: number, k: number) {
  const { circleRx: rx, circleRy: ry, circleMs } = BITE_SHADOW
  // bắt đầu ở điểm gần mồi nhất (góc π), đi vòng ra xa rồi về
  const a = Math.PI + ((t - start) / circleMs) * 2 * Math.PI
  // vòng lượn ngắn (circleMs) nên quay đầu chậm hơn bóng lượn ngoài, chừng gần một giây
  const facing = facingFrom(-Math.sin(a), 2.5)
  return { dx: (rx + 24 + rx * Math.cos(a)) * k, dy: (-34 + ry * Math.sin(a)) * k, heading: headingOf(facing), facing }
}

/**
 * Bóng cá cắn câu tại t, tính từ kế hoạch cắn. `bait` là vị trí mồi trên màn hình (px).
 * Trả null khi chưa có cá tới, kế hoạch rỗng, hoặc cá đã bỏ đi hẳn.
 */
export function biteShadow(plan: SpeciesBitePlan | undefined, t: number, bait: { x: number; y: number }, k: number, calm = false): BiteShadow | null {
  if (!plan || plan.empty) return null
  const B = BITE_SHADOW
  const rs = roundsOf(plan)
  const size = shadowSize(plan)
  const bob = calm ? 0.4 : 1
  const hover = (time: number) => ({ dx: B.hoverDx * k + Math.sin(time / 900) * 4 * k * bob, dy: (-6 + Math.sin(time / 650) * 3 * bob) * k })
  // facing: số −1..1 khi đang quay đầu (dấu cho heading), hoặc chỉ ±1
  const pose = (dx: number, dy: number, facing: number, alpha: number, beat: number, state: BiteShadowState, round: number, peck = 0): BiteShadow => ({
    x: bait.x + dx,
    y: bait.y + dy,
    heading: headingOf(facing),
    ...(facing === 1 || facing === -1 ? {} : { facing }),
    alpha,
    size,
    beat,
    state,
    round,
    peck,
  })
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i]!
    const holdEnd = r.strikeClose + B.holdMs
    const prevEnd = i === 0 ? plan.castAt : rs[i - 1]!.strikeClose + B.holdMs
    const gap = Math.max(0, r.nibbleStart - prevEnd)
    const appr = i === 0 ? Math.min(B.approachMs, gap) : Math.min(B.approachMs, gap * 0.45)
    const apprStart = r.nibbleStart - appr
    if (t < apprStart) {
      if (i === 0) return null
      // giữa hai đợt: lùi ra rồi lượn vòng chờ đợt sau (đang ngậm mồi quay mặt vào bờ, quay dần ra theo vòng lượn)
      const take = { dx: 0, dy: 0 }
      const c = circlePoint(t, prevEnd + B.backOffMs, k)
      const u = ease((t - prevEnd) / B.backOffMs)
      const turn = clamp((t - prevEnd) / TURN_MS, 0, 1)
      return pose(lerp(take.dx, c.dx, u), lerp(take.dy, c.dy, u), lerp(-1, u < 1 ? lerp(1, c.facing, u) : c.facing, turn), 1, 0.5, 'circle', i - 1)
    }
    if (t < r.nibbleStart) {
      const h = hover(r.nibbleStart)
      const from =
        i === 0
          ? { dx: B.farDx * k, dy: -60 * k, facing: -1 }
          : (() => {
              const c = circlePoint(apprStart, prevEnd + B.backOffMs, k)
              return { dx: c.dx, dy: c.dy, facing: c.facing }
            })()
      const u = appr <= 0 ? 1 : ease((t - apprStart) / appr)
      // quay đầu theo hướng bơi lúc đầu, rồi quay mặt vào mồi (như lúc rỉa) trước khi tới nơi
      const want = from.dx >= h.dx ? -1 : 1
      const turnMs = Math.max(1, Math.min(TURN_MS, appr / 2))
      const swim = lerp(from.facing, want, clamp((t - apprStart) / turnMs, 0, 1))
      const facing = lerp(swim, -1, clamp((t - (r.nibbleStart - turnMs)) / turnMs, 0, 1))
      return pose(lerp(from.dx, h.dx, u), lerp(from.dy, h.dy, u), facing, i === 0 ? ease(u * 2) : 1, 0.6, 'approach', i)
    }
    if (t < r.strikeOpen) {
      const h = hover(t)
      const peck = peckAt(plan, t)
      return pose(h.dx * (1 - peck), h.dy * (1 - peck), -1, 1, 0.3 + 0.5 * peck, 'nibble', i, peck)
    }
    if (t < holdEnd) {
      // ngậm mồi, kéo mồi theo hướng phao báo: chìm thì kéo xuống, nổi thì nâng lên
      const u = ease((t - r.strikeOpen) / 200)
      const tug = 4 * signalDir(plan.signal.kind) * u * k
      // từ chỗ đang lượn lao vào ngậm mồi trong 200 ms, không nhảy cóc
      const h = hover(r.strikeOpen)
      const p0 = 1 - peckAt(plan, r.strikeOpen)
      return pose(h.dx * p0 * (1 - u), h.dy * p0 * (1 - u) + tug, -1, 1, 0.8, 'take', i, 1)
    }
    if (i === rs.length - 1) {
      const u = (t - holdEnd) / B.leaveMs
      if (u >= 1) return null
      const e = ease(u)
      const turn = clamp((t - holdEnd) / TURN_MS, 0, 1)
      return pose(lerp(0, (B.farDx + 120) * k, e), lerp(0, -90 * k, e), lerp(-1, 1, turn), 1 - ease((u - 0.4) / 0.6), 1, 'leave', i)
    }
  }
  return null
}

/** Cá hoảng hay sổng: từ chỗ cũ vụt ra xa, chìm dần vào nước đục rồi mất hẳn. Hết đường thì null. */
export function flee(from: ShadowPose, sinceMs: number, k: number): ShadowPose | null {
  const u = sinceMs / 1_800
  if (u >= 1) return null
  const e = ease(u)
  // vụt quay đầu ra hồ, nhanh hơn quay đầu thường nhưng vẫn qua vài khung hình
  const facing = lerp(facingOf(from), 1, clamp(sinceMs / (TURN_MS / 2), 0, 1))
  return { ...from, x: from.x + 380 * k * e, y: from.y + 50 * k * e, heading: headingOf(facing), facing, alpha: from.alpha * (1 - ease(u)), beat: 1 }
}

// ---------------------------------------------------------------- bóng cá lượn ngoài (trang trí)

export interface AmbientSpec {
  /** 0 = sát mặt, 1 = sát đáy */
  depth: number
  /** chu kỳ đi một lượt qua lại (ms) */
  periodMs: number
  phase: number
  size: number
  /** khoảng ngang bóng lượn, phần của bề rộng vùng nước */
  from: number
  to: number
  alpha: number
}

/** Danh sách bóng lượn, chỉ phụ thuộc seed: cùng seed cùng đàn. Không nhận loài hay cân nặng nào. */
export function ambientShadows(seed: number, n: number): AmbientSpec[] {
  const rng = createRng(seed ^ 0x51ed270b)
  return Array.from({ length: n }, () => {
    const a = rng()
    const span = 0.35 + rng() * 0.55
    const from = rng() * (1 - span)
    return {
      depth: 0.25 + 0.7 * rng(),
      periodMs: 26_000 + rng() * 34_000,
      phase: rng() * Math.PI * 2,
      size: lerp(GENERIC_SIZE[0], GENERIC_SIZE[1], rng()),
      from,
      to: from + span,
      alpha: 0.35 + 0.35 * a,
    }
  })
}

/**
 * Vị trí bóng lượn tại t: qua lại chậm, chậm dần ở hai đầu như cá quay đầu. calm = chậm gấp đôi.
 * lure: có thảm mồi xả đáy (level 0..1) ở x thì đường lượn co về phía ổ và chìm sâu hơn, cá ăn đáy (lượn sâu) bị hút
 * mạnh hơn. column: có cột sương xả cột thì cá tầng giữa (lượn nông) lượn quanh cột, ở lưng chừng nước. Có cả hai thì
 * mỗi bóng theo ổ hút nó mạnh hơn. Chỉ để nhìn: không đổi gì trong kế hoạch cắn của sim.
 */
export function ambientPose(a: AmbientSpec, t: number, l: SceneLayout, calm = false, lure?: { x: number; level: number }, column?: { x: number; level: number }): ShadowPose {
  const ph = (t / (a.periodMs * (calm ? 2 : 1))) * 2 * Math.PI + a.phase
  const u = 0.5 - 0.5 * Math.cos(ph)
  // đầu gần bờ: chỗ đáy đã đủ sâu, cộng một thân cá, để lúc quay đầu ra hồ đuôi vẫn nằm trong nước
  const x0 = shoreX(l, 50) + (60 * a.size * AMBIENT_SCALE + 6) * l.k
  const free = lerp(x0, l.w + 40 * l.k, lerp(a.from, a.to, u))
  const deep = a.depth > 0.5
  const pullBed = lure ? clamp(lure.level, 0, 1) * (deep ? 0.8 : 0.3) : 0
  const pullCol = column ? clamp(column.level, 0, 1) * (deep ? 0.3 : 0.8) : 0
  const byCol = pullCol > pullBed
  const pull = byCol ? pullCol : pullBed
  const at = byCol ? column : lure
  // ổ gần bờ cũng không kéo cá vào sát hơn x0: không thì keepInWater phải lật cá quay vào bờ, lật qua lật lại từng khung
  const x = pull > 0 ? Math.max(x0, lerp(free, at!.x + (free - at!.x) * 0.3, pull)) : free
  const depth = lerp(a.depth, byCol ? 0.45 : 0.85, pull * 0.6)
  // quay đầu êm ở hai đầu đường lượn (vận tốc ngang ∝ sin ph); hướng lật ngay thì đáy dưới đuôi đổi bên, mõm nhảy cả chục px
  const facing = facingFrom(Math.sin(ph))
  const heading = headingOf(facing)
  // đáy dưới cả thân cá, tính cả hai phía mõm (không theo hướng): quay đầu thì độ sâu không đổi, mõm không nhảy lên xuống
  const body = 60 * a.size * AMBIENT_SCALE * l.k
  const floor = Math.min(bottomAt(l, x), bottomAt(l, x - body), bottomAt(l, x + body))
  const y = lerp(l.waterY + 30 * l.k, floor - 18 * l.k, depth) + Math.sin(ph * 3) * 6 * l.k
  const pose: ShadowPose = { x, y: Math.max(l.waterY + 16 * l.k, Math.min(y, floor - 14 * l.k)), heading, facing, alpha: a.alpha, size: a.size, beat: 0.3 }
  return keepInWater(l, pose, l.k * AMBIENT_SCALE)
}

// ---------------------------------------------------------------- xả mồi (chỉ để nhìn)

/** Xả đáy: vài viên to ném tay, chìm thẳng xuống đáy, vỡ thành vụn lan ra sát đáy (thành thảm mồi, chumCarpet). */
export const CHUM_LOOK = {
  balls: 3,
  /** mỗi viên ném cách nhau */
  gapMs: 160,
  flightMs: 650,
  /** chìm thẳng từ mặt nước xuống tới đáy */
  sinkMs: 1_800,
  /** vụn mồi lan ra sát đáy rồi lẫn vào thảm mồi */
  crumbMs: 4_000,
  crumbsPerBall: 8,
} as const

/** Tổng thời gian diễn một lần xả đáy, sau đó chỉ còn thảm mồi ở đáy (chumCarpet). */
export const CHUM_SHOW_MS = (CHUM_LOOK.balls - 1) * CHUM_LOOK.gapMs + CHUM_LOOK.flightMs + CHUM_LOOK.sinkMs + CHUM_LOOK.crumbMs

export interface ChumDot {
  x: number
  y: number
  r: number
  alpha: number
}

export interface ChumThrow {
  /** viên mồi đang bay (trên mặt nước) */
  air: ChumDot[]
  /** viên mồi đang chìm (dưới mặt nước) */
  balls: ChumDot[]
  /** vụn mồi sau khi viên vỡ ở đáy */
  crumbs: ChumDot[]
  /** gợn chỗ từng viên chạm nước */
  ripples: RippleSource[]
}

/**
 * Một lần xả đáy tại t (ms kể từ lúc ném `at`): ba viên to bay từ tay người câu ra chỗ xả (spotX), chạm nước thành
 * gợn, chìm thẳng xuống đáy rồi vỡ thành vụn lan ra hai bên sát đáy. Vị trí từ seed, tất định. calm (giảm chuyển
 * động): không bay, viên hiện luôn ở mặt nước, ít vụn hơn. Hết CHUM_SHOW_MS thì rỗng.
 */
export function chumThrow(seed: number, at: number, t: number, hand: { x: number; y: number }, spotX: number, l: SceneLayout, calm = false): ChumThrow {
  const C = CHUM_LOOK
  const out: ChumThrow = { air: [], balls: [], crumbs: [], ripples: [] }
  const since = t - at
  if (since < 0 || since > CHUM_SHOW_MS) return out
  const rng = createRng((seed ^ Math.floor(at)) >>> 0)
  const k = l.k
  const flight = calm ? 0 : C.flightMs
  for (let i = 0; i < C.balls; i++) {
    const x = clamp(spotX + (rng() - 0.5) * 36 * k, l.castNearX - 20 * k, l.w - 20 * k)
    const r = (6 + rng() * 2) * k
    const start = at + i * C.gapMs
    const land = start + flight
    const floor = bottomAt(l, x)
    out.ripples.push({ x, at: land, strength: 1.8 })
    const crumbs = Array.from({ length: calm ? 3 : C.crumbsPerBall }, () => ({ dx: (rng() - 0.5) * 110 * k, r: (1.2 + rng() * 1.6) * k, lag: rng() * 0.25 }))
    if (t < start) continue
    if (t < land) {
      const p = castFlight(hand, { x, y: l.waterY }, (t - start) / flight, k)
      out.air.push({ ...p, r, alpha: 1 })
      continue
    }
    // chìm thẳng (viên nặng): chậm lúc đầu, rơi đều dần
    const sink = (t - land) / C.sinkMs
    if (sink < 1) {
      out.balls.push({ x, y: lerp(l.waterY + r, floor - r * 0.8, sink * (0.4 + 0.6 * sink)), r, alpha: 0.95 })
      continue
    }
    const cu = (t - land - C.sinkMs) / C.crumbMs
    if (cu >= 1) continue
    // vỡ ở đáy: vụn lan ngang, nằm sát đáy (nảy lên chút lúc vừa vỡ)
    for (const c of crumbs) {
      const v = clamp((cu - c.lag) / (1 - c.lag), 0, 1)
      const cx = x + c.dx * Math.sqrt(v)
      const floorC = bottomAt(l, cx)
      const hop = 5 * Math.sin(Math.PI * Math.min(1, v * 2)) * (1 - v)
      out.crumbs.push({ x: cx, y: floorC - (2 + hop) * k - c.r, r: c.r, alpha: 0.9 * (1 - ease((cu - 0.55) / 0.45)) })
    }
  }
  return out
}

/** Thảm mồi xả đáy: dải dẹt ôm sát đáy quanh ổ, rộng và đậm theo mức ổ đáy (0..1). `top` là mép trên, theo đáy. */
export function chumCarpet(level: number, spotX: number, l: SceneLayout): { cx: number; rx: number; top: { x: number; y: number }[]; alpha: number } | null {
  const v = clamp(level, 0, 1)
  if (v < 0.02) return null
  const k = l.k
  const rx = (60 + 70 * v) * k
  const thick = (6 + 5 * v) * k
  const top = Array.from({ length: 17 }, (_, i) => {
    const u = i / 16
    const x = Math.max(l.bankX + 4 * k, spotX - rx + 2 * rx * u)
    // dày ở giữa, mỏng dần ra mép
    return { x, y: bottomAt(l, x) - thick * Math.sin(Math.PI * u) ** 0.7 }
  })
  return { cx: spotX, rx, top, alpha: 0.45 + 0.4 * v }
}

/** Xả cột: quăng cần có mồi xả bọc lưỡi, mồi chìm để lại vệt sương, chạm đáy là nhấc cần lên ngay. */
export const CHUM_CAST = {
  flightMs: 650,
  /** mồi chìm từ mặt nước xuống đáy (mồi xả nhẹ, chìm chậm hơn viên ném tay) */
  sinkMs: 2_200,
  /** nhấc cần: phao bay về ngọn cần */
  liftMs: 600,
  /** vệt sương mồi rơi để lại, loang rồi lẫn vào cột */
  trailMs: 3_000,
  puffs: 10,
} as const
export const CHUM_CAST_MS = CHUM_CAST.flightMs + CHUM_CAST.sinkMs + CHUM_CAST.trailMs

export interface ChumCast {
  /** đỉnh phao lúc đang bay ra, nằm trên mặt nước, hay bay về; không có = không vẽ */
  float?: { x: number; y: number }
  /** nắm mồi xả bọc lưỡi đang chìm */
  wad?: ChumDot
  /** vệt sương mồi rơi để lại */
  trail: ChumDot[]
  ripples: RippleSource[]
  stage: 'none' | 'flight' | 'sink' | 'lift' | 'trail'
}

/**
 * Một lần xả cột tại t: phao bay từ ngọn cần `tip` ra chỗ xả (như quăng câu), mồi xả chìm từ dưới phao xuống đáy, để
 * lại vệt sương theo đường rơi; chạm đáy thì phao bay về ngọn cần, vệt sương còn loang thêm một lúc. calm: không
 * bay ra, không bay về (phao hiện luôn ở chỗ xả rồi biến mất), vệt sương không loang. Hết CHUM_CAST_MS thì rỗng.
 */
export function chumCast(seed: number, at: number, t: number, tip: { x: number; y: number }, spotX: number, l: SceneLayout, calm = false): ChumCast {
  const C = CHUM_CAST
  const out: ChumCast = { trail: [], ripples: [], stage: 'none' }
  const since = t - at
  if (since < 0 || since > CHUM_CAST_MS) return out
  const k = l.k
  const flight = calm ? 0 : C.flightMs
  const land = at + flight
  const floor = bottomAt(l, spotX)
  const onWater = { x: spotX, y: l.waterY - 9 * k }
  const top = l.waterY + 6 * k
  const wadAt = (u: number) => lerp(top, floor - 5 * k, u * (0.5 + 0.5 * u))
  out.ripples.push({ x: spotX, at: land, strength: 2 })
  if (t < land) {
    out.stage = 'flight'
    out.float = castFlight(tip, onWater, (t - at) / Math.max(1, flight), k)
    return out
  }
  const sink = (t - land) / C.sinkMs
  const rng = createRng((seed ^ Math.floor(at) ^ 0x5bd1) >>> 0)
  // vệt sương: mỗi đám hiện khi mồi rơi qua, loang ra, nhạt dần
  for (let i = 0; i < C.puffs; i++) {
    const u = (i + 0.5) / C.puffs
    const jitter = (rng() - 0.5) * 8 * k
    const age = t - (land + C.sinkMs * u * (0.5 + 0.5 * u))
    if (age < 0) continue
    const grow = calm ? 0.5 : clamp(age / C.trailMs, 0, 1)
    const fade = 1 - ease((t - land - C.sinkMs) / C.trailMs)
    if (fade <= 0) continue
    out.trail.push({ x: spotX + jitter * (1 + grow), y: wadAt(u) - (calm ? 0 : grow * 10 * k), r: (3 + 9 * grow) * k, alpha: 0.5 * fade })
  }
  if (sink < 1) {
    out.stage = 'sink'
    out.float = onWater
    out.wad = { x: spotX, y: wadAt(sink), r: 4.5 * k * (1 - 0.4 * sink), alpha: 0.95 }
    return out
  }
  const lift = (t - land - C.sinkMs) / C.liftMs
  if (!calm && lift < 1) {
    out.stage = 'lift'
    out.float = castFlight(onWater, tip, lift, k * 0.5)
    return out
  }
  out.stage = 'trail'
  return out
}

/**
 * Cột sương xả cột: đứng từ gần mặt nước xuống đáy ở chỗ ổ, mép loang, đám sương dâng dần lên (calm: đứng yên,
 * không dâng), to và đậm theo mức cột (0..1, tan nhanh theo sim).
 */
export function chumColumn(level: number, spotX: number, l: SceneLayout, t: number, calm = false): { x: number; top: number; bottom: number; w: number; alpha: number; puffs: ChumDot[] } | null {
  const v = clamp(level, 0, 1)
  if (v < 0.02) return null
  const k = l.k
  const top = l.waterY + 10 * k
  const bottom = bottomAt(l, spotX) - 3 * k
  const w = (18 + 22 * v) * k
  const puffs = Array.from({ length: 7 }, (_, i) => {
    const f = calm ? (i + 0.5) / 7 : (t / 9_000 + i / 7) % 1
    return {
      x: spotX + Math.sin(i * 2.3 + (calm ? 0 : t / 2_600)) * w * 0.35,
      y: lerp(bottom, top, f),
      // dâng lên thì loang ra, nhạt dần ở gần mặt
      r: (5 + 7 * f) * k * (0.7 + 0.5 * v),
      alpha: (0.18 + 0.32 * v) * Math.sin(Math.PI * f),
    }
  })
  return { x: spotX, top, bottom, w, alpha: 0.18 + 0.4 * v, puffs }
}

/**
 * Mức ổ để vẽ ngay sau một lần xả (`since` ms trước): còn ở mức cũ `before` tới lúc mồi tới chỗ (`delayMs`), rồi
 * đậm dần lên mức sim `level` trong `rampMs`. Ngoài lúc đó thì đúng mức sim.
 */
export function chumShown(level: number, before: number, since: number, delayMs: number, rampMs: number): number {
  if (since < 0 || since >= delayMs + rampMs) return level
  return lerp(Math.min(before, level), level, ease((since - delayMs) / rampMs))
}

// ---------------------------------------------------------------- trận kéo

/**
 * Cá đang dính câu. Khoảng cách cá (distanceM) chia theo tầm quăng: ở tầm quăng thì nằm dưới chỗ phao,
 * kéo gần thì sát bờ, cá lấy dây thì ra xa hơn phao. Cá còn sung thì ở sâu, đuối dần thì nổi lên.
 * Mặt cắt nhìn ngang, còn hướng cá chạy (fishDir) là sang trái/phải của người câu, tức là vào gần hay ra xa
 * người xem: chạy sang trái thì bóng to và đậm lên (gần mắt), sang phải thì nhỏ và nhạt đi.
 * Mõm cá quay về bờ khi bị dắt; lúc vùng chạy thì quay ra hồ, quẫy mạnh.
 */
export function hookedShadow(f: FightState, castDistanceM: number, size: number, t: number, l: SceneLayout, reach: CastReach, calm = false): ShadowPose {
  const along = clamp(f.distanceM / Math.max(1, castDistanceM), 0, 1.6)
  const x = xAtMetres(reach, f.distanceM)
  const floor = bottomAt(l, x)
  const surging = isSurging(f)
  const depth = clamp(0.15 + 0.55 * f.stamina * Math.min(1, along * 1.4), 0.06, 0.75)
  const amp = (surging ? 1 : 0.35) * (calm ? 0.35 : 1)
  const wiggle = Math.sin(t / 70) * 7 * amp * l.k
  const y = lerp(l.waterY + 14 * l.k, floor - 16 * l.k, depth) + Math.sin(t / 110) * 4 * amp * l.k
  const pose: ShadowPose = {
    x: x + wiggle,
    y,
    heading: surging ? 1 : -1,
    alpha: 0.85 - f.fishDir * 0.12,
    size: size * (1 - f.fishDir * 0.08),
    beat: surging ? 1 : 0.5,
  }
  return keepInWater(l, pose, l.k)
}

/** Cá đuối được nhấc khỏi nước: từ mặt nước sát bờ lên tới dưới ngọn cần. u: 0..1. */
export function liftPose(from: { x: number; y: number }, tip: { x: number; y: number }, sinceMs: number, k: number) {
  const u = ease(sinceMs / 900)
  return { x: lerp(from.x, tip.x, u), y: lerp(from.y, tip.y + 46 * k, u) - Math.sin(Math.PI * u) * 30 * k, u, sway: Math.sin(sinceMs / 380) * (1 - u * 0.5) }
}

// ---------------------------------------------------------------- người câu

export interface AnglerPose {
  /** độ ngả người ra sau (độ), 0 = ngồi thẳng */
  lean: number
  /** góc cần so với phương ngang (độ), dương = chếch lên */
  rodAngle: number
  /** 0..1: cần cong bao nhiêu */
  bend: number
  /** đang gồng kéo (giữ nút / Space / giữ chuột) */
  straining: boolean
  /** gãy cần: khúc ngọn gập xuống */
  snapped: boolean
  /** dây chùng, không nối với cá */
  slack: boolean
}

export function anglerPose(phase: Phase, reeling: boolean, tension: number, result: Result | undefined, sinceResultMs: number): AnglerPose {
  const still: AnglerPose = { lean: 0, rodAngle: 28, bend: 0.05, straining: false, snapped: false, slack: false }
  switch (phase) {
    case 'ready':
      return { ...still, rodAngle: 62 }
    case 'charging':
      return { ...still, lean: 6, rodAngle: 105 }
    case 'sinking':
    case 'waiting':
      return still
    case 'fighting':
    case 'landable': {
      const tn = clamp(tension, 0, 1)
      return reeling
        ? { lean: 16 + 14 * tn, rodAngle: 52 + 18 * tn, bend: 0.25 + 0.75 * tn, straining: true, snapped: false, slack: false }
        : { lean: 3, rodAngle: 38, bend: 0.15 + 0.4 * tn, straining: false, snapped: false, slack: false }
    }
    case 'result': {
      const kind = result?.kind
      // giật hụt hoặc đứt dây: người hẫng ra sau rồi ngồi lại
      const lurch = 18 * (1 - ease(sinceResultMs / 700))
      if (kind === 'rod_broke') return { lean: lurch, rodAngle: 40, bend: 0, straining: false, snapped: true, slack: true }
      if (kind === 'broke' || kind === 'escaped') return { ...still, lean: lurch, rodAngle: 45, slack: true }
      if (kind === 'landed') return { ...still, lean: 8, rodAngle: 55, bend: 0.3 }
      if (kind === 'too_early' || kind === 'too_late' || kind === 'nothing') return { ...still, lean: 10 * (1 - ease(sinceResultMs / 500)), rodAngle: 60, slack: false }
      return { ...still, rodAngle: 50 }
    }
  }
}

/** Cần đang lắp là cành tre (id `canh_...`, như hình nhỏ trong ui/icons/ItemArt.tsx): mặt cắt vẽ kiểu riêng. */
export const isTwigRod = (rodId: string | undefined) => !!rodId?.startsWith('canh_')

/** Cành tre dài chừng này đơn vị (cần thường 230): ngắn, chưa tới nửa cần tre 3m6. */
export const TWIG_LEN = 112

export interface TwigRod {
  /** đường cong cành: từ tay (grip) qua ctrl tới ngọn; không có cán lòi ra sau tay */
  ctrl: { x: number; y: number }
  tip: { x: number; y: number }
  /** mắt tre: điểm trên cành và hướng vạch (độ, so với phương ngang) */
  nodes: { x: number; y: number; deg: number }[]
  /** lá tre: gốc lá trên cành, hướng lá (độ, so với phương ngang, dương = chĩa lên), dài (px) */
  leaves: { x: number; y: number; deg: number; len: number }[]
  /** gãy: chỗ gãy (giữa cành) và đầu khúc ngọn rủ xuống */
  joint: { x: number; y: number }
  brokenTip: { x: number; y: number }
}

/**
 * Cành tre trong mặt cắt (người câu cầm một tay): que ngắn, tự cong rủ về phía ngọn (cong thêm khi cá kéo: bend),
 * vài mắt tre, mấy chiếc lá chìa ra ở nửa ngọn. grip: chỗ tay nắm (px); rodDeg: góc cần (anglerPose.rodAngle).
 */
export function twigRod(grip: { x: number; y: number }, rodDeg: number, bend: number, k: number): TwigRod {
  const L = TWIG_LEN * k
  const a = (rodDeg * Math.PI) / 180
  const tipA = a - ((14 + bend * 40) * Math.PI) / 180
  const ctrl = { x: grip.x + Math.cos(a) * L * 0.55, y: grip.y - Math.sin(a) * L * 0.55 }
  const tip = { x: grip.x + Math.cos(tipA) * L, y: grip.y - Math.sin(tipA) * L }
  const at = (u: number) => ({ x: (1 - u) * (1 - u) * grip.x + 2 * u * (1 - u) * ctrl.x + u * u * tip.x, y: (1 - u) * (1 - u) * grip.y + 2 * u * (1 - u) * ctrl.y + u * u * tip.y })
  // hướng cành tại u (độ, dương = chếch lên)
  const dirAt = (u: number) => {
    const dx = 2 * (1 - u) * (ctrl.x - grip.x) + 2 * u * (tip.x - ctrl.x)
    const dy = 2 * (1 - u) * (ctrl.y - grip.y) + 2 * u * (tip.y - ctrl.y)
    return (Math.atan2(-dy, dx) * 180) / Math.PI
  }
  const nodes = [0.22, 0.46, 0.7].map((u) => ({ ...at(u), deg: dirAt(u) + 90 }))
  // lá: so le hai bên cành, lá gần ngọn ngắn hơn; lá bên dưới rủ xuống
  const leaves = [
    { u: 0.58, side: 1, len: 17 },
    { u: 0.72, side: -1, len: 15 },
    { u: 0.86, side: 1, len: 12 },
    { u: 0.97, side: -1, len: 9 },
  ].map(({ u, side, len }) => ({ ...at(u), deg: dirAt(u) + side * 38 - 12, len: len * k }))
  const joint = at(0.5)
  return { ctrl, tip, nodes, leaves, joint, brokenTip: { x: joint.x + 12 * k, y: joint.y + L * 0.42 } }
}

// ---------------------------------------------------------------- hạt lơ lửng

export interface Particle {
  x: number
  y: number
  r: number
  speed: number
}

/** Hạt bùn lơ lửng (phần của vùng nước), từ seed. */
export function particles(seed: number, n: number): Particle[] {
  const rng = createRng(seed ^ 0x7f4a7c15)
  return Array.from({ length: n }, () => ({ x: rng(), y: rng(), r: 0.6 + rng() * 1.6, speed: 0.004 + rng() * 0.01 }))
}

/** Vị trí hạt tại t (phần của vùng nước, 0..1): trôi ngang chậm, lắc nhẹ. */
export function particleAt(p: Particle, t: number): { x: number; y: number } {
  const s = t / 1000
  return { x: (((p.x + s * p.speed) % 1) + 1) % 1, y: p.y + Math.sin(s * 0.5 + p.x * 20) * 0.01 }
}

// ---------------------------------------------------------------- mặt hồ: sóng, gợn, ánh sáng, thời tiết (chỉ để nhìn)

/** Trời để vẽ: loại thời tiết, hoặc 'flood' cho ngày mưa lũ (dữ liệu là kind 'rain' kèm `Weather.flood`, src/sim/world.ts). */
export type WeatherLook = WeatherKind | 'flood'
/** Trời để vẽ của một ngày: ngày lũ (`w.flood`) vẽ kiểu lũ, còn lại theo `w.kind`. */
export const weatherLook = (w: Pick<Weather, 'kind' | 'flood'> | undefined): WeatherLook => (!w ? 'sunny' : w.flood ? 'flood' : w.kind)

export interface Mood {
  night: boolean
  skyTop: string
  skyLow: string
  trees: string
  waterTop: string
  waterBottom: string
  groundTop: string
  groundBottom: string
  /** phủ tối cả cảnh (đêm), 0 = không */
  dim: number
  /** 0..1: độ sáng lấp lánh trên mặt nước và vệt nắng dưới nước */
  light: number
  /** hệ số biên độ sóng */
  chop: number
  /** số hạt mưa rơi xuống mặt hồ cùng lúc (0 = không mưa) */
  rain: number
}

// ---------------------------------------------------------------- kiểu cảnh theo địa điểm

/** Địa điểm theo kiểu cảnh (như cảnh 3D): cảnh vật 2D vẽ theo kiểu này (game/crossSectionScenery.ts). */
export type SkylineTheme = 'fee_pond' | 'river' | 'mountain' | 'lotus' | 'quarry' | 'amazon'

/** Buổi của bầu trời: đêm 19h–5h, sáng sớm và chiều muộn (5h–7h, 17h–19h) là hoàng hôn. Dùng chung cho 2D và 3D. */
export function skyPhase(hour: number): 'day' | 'dusk' | 'night' {
  if (hour < 5 || hour >= 19) return 'night'
  return hour < 7 || hour >= 17 ? 'dusk' : 'day'
}

/**
 * Màu trời, màu nước theo giờ và thời tiết (đêm 19h–5h như cảnh 3D). Thuần, rẻ: chỉ là bảng màu.
 * muddy: sông nước nâu đục (Sông Amazon); mưa lũ (flood) thì nước còn đục hơn, sóng to, mưa dày nhất.
 */
export function moodFor(hour: number, weather: WeatherLook, muddy = false): Mood {
  const phase = skyPhase(hour)
  const night = phase === 'night'
  const dusk = phase === 'dusk'
  const grey = weather !== 'sunny'
  const sky = night
    ? { skyTop: '#0b1620', skyLow: '#1c2b35', trees: '#101c16' }
    : dusk
      ? { skyTop: grey ? '#8a8f96' : '#e2a76f', skyLow: grey ? '#b9b5a8' : '#f4d9a8', trees: '#4f5e45' }
      : grey
        ? { skyTop: '#a9b4b8', skyLow: '#d4d7cf', trees: '#7d8c74' }
        : { skyTop: '#9cc7dd', skyLow: '#e8efe0', trees: '#8fa483' }
  const flood = weather === 'flood'
  const water = muddy || flood
    ? night
      ? { waterTop: '#3a3022', waterBottom: '#120e08' }
      : flood
        ? { waterTop: '#7a6440', waterBottom: '#2e2416' }
        : { waterTop: '#806a46', waterBottom: '#33281a' }
    : night
      ? { waterTop: '#2b3a32', waterBottom: '#0e140f' }
      : grey
        ? { waterTop: '#506650', waterBottom: '#1f281b' }
        : { waterTop: '#5d7652', waterBottom: '#26301f' }
  const light = night ? 0.15 : weather === 'sunny' ? (dusk ? 0.6 : 1) : weather === 'fog' ? 0.25 : 0.4
  const chop = weather === 'storm' ? 2.2 : flood ? 1.8 : weather === 'rain' ? 1.4 : weather === 'fog' ? 0.6 : 1
  const rain = flood ? 20 : weather === 'storm' ? 14 : weather === 'rain' ? 8 : 0
  const ground = night ? { groundTop: '#3a2d1f', groundBottom: '#17110b' } : { groundTop: '#6b5236', groundBottom: '#3a2b1c' }
  return { night, ...sky, ...water, ...ground, dim: night ? 0.32 : grey ? 0.06 : 0, light, chop, rain }
}

/** Độ cao mặt nước tại x (px): vài sóng sin cộng lại. calm = biên độ nhỏ, chậm hơn. */
export function surfaceY(l: SceneLayout, x: number, t: number, chop = 1, calm = false): number {
  const a = (calm ? 0.3 : 1) * chop * l.k
  const s = t / (calm ? 2 : 1) / 1000
  const u = x / l.k
  return l.waterY + a * (1.6 * Math.sin(u / 38 + s * 1.3) + 0.9 * Math.sin(u / 17 - s * 2.1) + 0.5 * Math.sin(u / 7.5 + s * 3.4))
}

export interface RippleSource {
  x: number
  at: number
  /** 1 = gợn thường quanh phao, 3 = bọt lúc quăng hay giật */
  strength: number
}

export interface Ring {
  x: number
  rx: number
  ry: number
  alpha: number
}

export const RIPPLE_MS = 1_800

/** Vòng gợn đang loang tại t: mỗi nguồn loang ra rồi mờ dần trong RIPPLE_MS × cường độ. */
export function ringsAt(sources: readonly RippleSource[], t: number, k: number): Ring[] {
  const out: Ring[] = []
  for (const s of sources) {
    const life = RIPPLE_MS * (0.7 + 0.3 * s.strength)
    const u = (t - s.at) / life
    if (u < 0 || u >= 1) continue
    const r = (6 + 26 * s.strength * Math.sqrt(u)) * k
    out.push({ x: s.x, rx: r, ry: r * 0.18, alpha: (1 - u) * Math.min(1, 0.35 + 0.2 * s.strength) })
  }
  return out
}

/**
 * Nguồn gợn quanh phao từ kế hoạch cắn: phao chạm nước lúc quăng (mạnh), mỗi nhịp phao giật (vừa), lúc cá ăn
 * thật ở mỗi đợt (mạnh), cộng một vòng nhỏ đều đặn quanh phao đang nằm yên. Chỉ lấy các nguồn gần t.
 */
export function floatRipples(plan: SpeciesBitePlan | undefined, castAt: number | undefined, x: number, t: number, landMs = 150): RippleSource[] {
  const out: RippleSource[] = []
  const near = (at: number) => at <= t && t - at < RIPPLE_MS * 2
  if (castAt !== undefined && near(castAt + landMs)) out.push({ x, at: castAt + landMs, strength: 3 })
  if (plan) {
    for (const w of plan.twitches) if (near(w.at)) out.push({ x, at: w.at, strength: 1.6 + Math.min(1, Math.abs(w.amp)) })
    if (!plan.empty) for (const r of roundsOf(plan)) if (near(r.strikeOpen)) out.push({ x, at: r.strikeOpen, strength: 2.6 })
  }
  if (castAt !== undefined) {
    const every = 2_600
    const last = Math.floor((t - castAt) / every) * every + castAt
    for (const at of [last, last - every]) if (at > castAt + 1_000 && near(at)) out.push({ x, at, strength: 0.7 })
  }
  return out
}

/** Hạt mưa chạm mặt hồ: mỗi khe 600 ms một lứa vị trí mới từ seed (phần của bề rộng vùng nước). */
export function rainDrops(seed: number, n: number, t: number): RippleSource[] {
  const slot = 600
  const out: RippleSource[] = []
  for (const s of [Math.floor(t / slot), Math.floor(t / slot) - 1]) {
    const rng = createRng((seed ^ (s * 2654435761)) >>> 0)
    for (let i = 0; i < n; i++) out.push({ x: rng(), at: s * slot + rng() * slot, strength: 0.35 })
  }
  return out.filter((d) => d.at <= t)
}

export interface Droplet {
  x: number
  y: number
  r: number
}

/**
 * Bọt nước khi cá dính câu vùng lên sát mặt: chỉ khi đang vùng chạy và mõm cá cách mặt nước chưa tới 50 đơn vị.
 * Mỗi giọt bay theo đường parabol, chu kỳ ngắn, từ seed.
 */
export function splash(fish: { x: number; y: number }, surging: boolean, t: number, l: SceneLayout, seed: number, calm = false): Droplet[] {
  const depth = (fish.y - l.waterY) / l.k
  if (!surging || depth > 50) return []
  const power = 1 - depth / 50
  const rng = createRng(seed >>> 0)
  const n = calm ? 4 : 10
  return Array.from({ length: n }, () => {
    const period = 420 + rng() * 380
    const off = rng() * period
    const u = ((t + off) % period) / period
    const vx = (rng() - 0.5) * 70
    const vy = 40 + rng() * 50
    return {
      x: fish.x + vx * u * l.k * power,
      y: l.waterY - (vy * u - vy * u * u) * 2 * l.k * power,
      r: (1.2 + rng() * 1.6) * l.k,
    }
  })
}

/** Ánh lấp lánh trên mặt nước: vị trí từ seed, sáng tắt theo t. Trả alpha 0..1 cho từng đốm. */
export function glints(seed: number, n: number, t: number): { x: number; alpha: number; len: number }[] {
  const rng = createRng(seed ^ 0x1b873593)
  return Array.from({ length: n }, () => {
    const x = rng()
    const speed = 0.8 + rng() * 1.6
    const ph = rng() * Math.PI * 2
    return { x, len: 6 + rng() * 14, alpha: Math.max(0, Math.sin((t / 1000) * speed + ph)) ** 3 }
  })
}
