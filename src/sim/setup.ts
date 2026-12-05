/**
 * Đồ nghề, mồi, cân phao và điều kiện nước ảnh hưởng tới việc cá cắn. Toàn hàm thuần.
 *
 *   trọng số loài = trọng số ở hồ × giờ ăn × hợp mồi (khẩu vị đổi theo nhiệt độ nước) × hợp nhiệt độ × hợp tầng nước × ngại dây × cỡ lưỡi
 *   thời gian chờ = cơ bản ÷ độ hấp dẫn tổng (có trần, có sàn)
 *   độ to của phao = cân phao × loại phao × độ sâu có đúng không
 */
import { type ChumLevels, chumLevelsOf, chumSpeciesFactor, type ChumSpots } from './chum'
import type { WeatherKind } from '../data/types'
import { AXES, type Axes, BAIT, type FloatGear, type Hook, type Line, type LiveBait, type Location, type Rig, type Species } from '../content'

/** Tình trạng câu lúc quăng, gom từ túi đồ của người chơi. */
export interface Setup {
  /** mồi trên lưỡi; null = lưỡi không có mồi. Mồi sống: vị của mồi sống (`live` cho biết là mồi gì) */
  bait: Axes | null
  /** đang móc mồi sống (giun, tôm...) thay cho mồi trộn từ chậu; không có = mồi trộn (hoặc không mồi) */
  live?: LiveBait
  rig: Rig
  float: FloatGear
  line: Line
  /** độ sâu phao đang đặt, cm (null = chưa dò đáy, dùng mặc định) */
  depthCm: number | null
  waterTempC: number
  /** sức chịu của bộ cần + dây; trận kéo đứt khi lực vượt mức này */
  strength: number
  /** sức chịu riêng của cần và của dây (strength = tích hai số này); quá tải thì phần yếu hơn hỏng trước */
  rodStrength?: number
  lineStrength?: number
  /** cần đang lắp, để biết cần nào gãy */
  rodId?: string
  /** độ H của cần đang lắp (sim/rodFit.ts); không có = coi như cần vừa mọi cỡ cá */
  ratingH?: number
  castBonusM: number
  /** độ đậm của ổ mồi xả ở chỗ đang câu, 0..1 (đã tính phân rã). Bản cũ: chỉ một số, coi là ổ đáy (xem chum.ts) */
  chum?: number
  /** độ đậm từng kiểu xả (ổ đáy, cột lửng), 0..1, đã tính phân rã; có thì dùng thay `chum` */
  chumLevels?: ChumLevels
  /** chỗ từng ổ (m từ bờ); lúc thả nút quăng, reduce nhân chumLevels theo độ lệch phao tới ổ (chumAtCast) */
  chumSpots?: ChumSpots
  /** lưỡi câu đang buộc; không có thì coi như lưỡi vừa mọi cỡ cá */
  hook?: Hook
  /** chỗ ngồi đang câu (id trong locations.json), cho điều kiện săn cá huyền thoại (sim/rarity.ts) */
  seatId?: string
  /** thời tiết của ngày, cho điều kiện săn cá huyền thoại */
  weather?: WeatherKind
  /** ngày mưa lũ (Weather.flood): ở hồ có `flood`, cá to vào bờ, nhiều huyền thoại hơn, phao báo nhỏ đi (nước đục) */
  flood?: boolean
  /** hệ số cắn theo loài từ tin chợ cá hôm đó (game/news.ts biteMulsOf), vd. mùa chép béo { chep: 1.15 }; không có = 1 */
  biteMul?: Readonly<Record<string, number>>
}

/** Mồi trên lưỡi rã sau bao lâu trong nước (ms giờ game, chưa nhân timeScale): mồi càng tơi rã càng nhanh. */
export function dissolveMs(bait: Axes | null): number {
  if (!bait) return 60_000
  return (240 - 120 * bait.loose) * 1000
}

/** Độ sâu mặc định khi chưa dò đáy: treo ngắn hơn đáy 30 cm, tức đang câu lửng mà không biết. */
export const UNSOUNDED_SHORT_CM = 30

/** Trộn một chậu mồi: trung bình có trọng số theo số muỗng. */
export function mixAxes(scoops: Record<string, number>): Axes {
  const total = Object.values(scoops).reduce((a, b) => a + b, 0)
  if (total <= 0) return { fishy: 0, sweet: 0, sour: 0, loose: 0 }
  const acc = { fishy: 0, sweet: 0, sour: 0, loose: 0 }
  for (const [id, n] of Object.entries(scoops)) {
    const ing = BAIT.ingredients.find((i) => i.id === id)
    if (!ing) continue
    for (const a of AXES) acc[a] += ing.axes[a] * n
  }
  // mùi (tanh, ngọt, chua) đậm theo tỉ lệ; một muỗng phụ gia mạnh cũng đủ đổi vị, nên nhân lên rồi kẹp
  const strong = (x: number) => Math.min(1, (x / total) * 2.2)
  return {
    fishy: strong(acc.fishy),
    sweet: strong(acc.sweet),
    sour: strong(acc.sour),
    loose: Math.min(1, Math.max(0, 0.35 + acc.loose / total)),
  }
}

/** Nước lệch khỏi mức trung tính tới đâu: −1 (mát hết cỡ) .. 0 .. 1 (ấm hết cỡ). */
export function warmth(waterTempC: number, rule = BAIT.tempShift): number {
  return Math.max(-1, Math.min(1, (waterTempC - rule.neutralC) / rule.fullAtC))
}

/**
 * Khẩu vị loài ở nhiệt độ nước này: `prefs` gốc (ở mức trung tính) lệch theo luật chung `tempShift`
 * nhân độ nhạy của loài. Nước ấm: tanh, chua, tơi hơn; nước mát: ngọt, mịn hơn.
 */
export function effectivePrefs(s: Species, waterTempC: number, rule = BAIT.tempShift): Axes {
  const k = warmth(waterTempC, rule) * s.tempSensitivity
  const out = { ...s.prefs }
  for (const a of AXES) out[a] = Math.max(0, Math.min(1, s.prefs[a] + k * rule.warm[a]))
  return out
}

/** Mồi hợp khẩu vị loài tới đâu ở nhiệt độ nước này: 0 (lạc đề) .. 1 (đúng ý). */
export function baitMatch(s: Species, bait: Axes, waterTempC: number): number {
  const prefs = effectivePrefs(s, waterTempC)
  let d = 0
  for (const a of AXES) d += Math.abs(prefs[a] - bait[a])
  return Math.max(0, 1 - d / AXES.length / 0.6)
}

export function tempFactor(s: Species, waterTempC: number): number {
  const [lo, hi] = s.waterTempC
  if (waterTempC >= lo && waterTempC <= hi) return 1
  const off = waterTempC < lo ? lo - waterTempC : waterTempC - hi
  return Math.max(0.2, 1 - off * 0.15)
}

/** Mồi cách đáy bao nhiêu cm (âm = treo lửng, dương = nằm đáy). */
export function baitOffsetCm(loc: Location, setup: Setup): number {
  const depth = setup.depthCm ?? loc.bottomDepthCm - UNSOUNDED_SHORT_CM
  return depth - loc.bottomDepthCm
}

export function layerFactor(s: Species, offsetCm: number): number {
  const hanging = offsetCm < -6
  if (s.layer === 'bottom') return hanging ? Math.max(0.25, 1 + offsetCm / 25) : 1
  return hanging ? 1.6 : 0.8
}

/** Cá nhỏ, nhát (diếc, trôi...) ngại dây to. */
export function shyFactor(s: Species, line: Line): number {
  return s.typicalG < 1000 ? line.shyFactor : 1
}

/** Cá nhỏ hơn cỡ lưỡi nhiều thì ngậm không trọn, ít ăn hơn: còn 0.4 khi nhỏ hơn 4 lần trở xuống. Cá to hơn không ngại lưỡi nhỏ. */
export const HOOK_SMALL_FISH_MIN = 0.4
export function hookFactor(s: Species, hook?: Hook): number {
  if (!hook) return 1
  const lo = hook.bestForG[0]
  if (s.typicalG >= lo) return 1
  const far = Math.min(1, Math.log(lo / s.typicalG) / Math.log(4))
  return 1 - (1 - HOOK_SMALL_FISH_MIN) * far
}

/** Lưỡi không mồi: cá vẫn thỉnh thoảng đớp nhầm. */
export const NO_BAIT_FACTOR = 0.15
/** Cá săn mồi gần như không đụng mồi trộn: hệ số mồi trộn nhân thêm ngần này. */
export const PREDATOR_ON_MIX = 0.05

/**
 * Hệ số mồi của một loài (nhân vào trọng số loài). Mồi trộn: 0,3 + 1,7 × hợp vị², cá săn mồi nhân PREDATOR_ON_MIX.
 * Mồi sống: theo cách ăn của loài, không theo vị: cá săn mồi `appeal.predator`, cá ăn tạp `appeal.omnivore`, cá ăn
 * thực vật, ăn lọc 0 (không đụng tới).
 */
export function baitFactor(s: Species, setup: Pick<Setup, 'bait' | 'live' | 'waterTempC'>): number {
  if (!setup.bait) return NO_BAIT_FACTOR
  if (setup.live) return s.diet === 'grazer' ? 0 : setup.live.appeal[s.diet]
  const mixed = 0.3 + 1.7 * baitMatch(s, setup.bait, setup.waterTempC) ** 2
  return s.diet === 'predator' ? mixed * PREDATOR_ON_MIX : mixed
}

/**
 * Hệ số nhân trọng số ở hồ của một loài theo hồ và ngày: loài huyền thoại nhân `legendaryMul` của hồ, ngày lũ ở hồ có
 * `flood` nhân thêm `flood.legendaryMul`. Loài khác, hồ khác: 1.
 */
export function lakeWeightMul(s: Pick<Species, 'rarity'>, loc: Pick<Location, 'legendaryMul' | 'flood'>, flood = false): number {
  if (s.rarity !== 'legendary') return 1
  return (loc.legendaryMul ?? 1) * (flood && loc.flood ? loc.flood.legendaryMul : 1)
}

/** Ngày lũ ở hồ có `flood`: cân rút ra kéo về phía cân tối đa `flood.sizeShift` phần đường (cá to vào bờ). */
export function floodWeight(weightG: number, maxG: number, loc: Pick<Location, 'flood'>, flood = false): number {
  if (!flood || !loc.flood || weightG >= maxG) return weightG
  return Math.round(weightG + (maxG - weightG) * loc.flood.sizeShift)
}

/**
 * Mồi cá sống (LiveBait.fish, chỉ ở hồ trong `onlyAt`): cá rất hiếm và huyền thoại nhân `rareMul` trọng số ở hồ (tính
 * vào base như điều kiện săn, để không làm cá tới nhanh hơn). Mồi khác, loài khác: 1.
 */
export function giantMul(s: Pick<Species, 'rarity'>, setup: Pick<Setup, 'live'> | undefined): number {
  const f = setup?.live?.fish
  return f && (s.rarity === 'very_rare' || s.rarity === 'legendary') ? f.rareMul : 1
}

/** Mồi cá sống: cân rút ra kéo về phía cân tối đa `fish.sizeShift` phần đường (cá to mới nuốt nổi con cá mồi). */
export function giantWeight(weightG: number, maxG: number, setup: Pick<Setup, 'live'> | undefined): number {
  const f = setup?.live?.fish
  if (!f || weightG >= maxG) return weightG
  return Math.round(weightG + (maxG - weightG) * f.sizeShift)
}

export function speciesWeight(s: Species, base: number, hourF: number, loc: Location, setup: Setup): number {
  const offsetCm = baitOffsetCm(loc, setup)
  const bait = baitFactor(s, setup)
  return base * hourF * bait * tempFactor(s, setup.waterTempC) * layerFactor(s, offsetCm) * shyFactor(s, setup.line) * hookFactor(s, setup.hook) * chumSpeciesFactor(s, chumLevelsOf(setup), offsetCm) * (setup.biteMul?.[s.id] ?? 1)
}

/**
 * Độ to của tín hiệu phao. Sai độ sâu: mồi nằm đáy quá nhiều thì phao "lụt", báo nhỏ;
 * phao nhạy và cân nhạy làm cả cú rỉa lẫn cú ăn thật hiện rõ hơn.
 */
export function signalScale(loc: Location, setup: Setup): number {
  const off = baitOffsetCm(loc, setup) - setup.rig.bottomOffsetCm
  const lazy = off > 6 ? Math.max(0.5, 1 - (off - 6) / 30) : 1
  // ngày lũ: nước đục ngầu, sóng, rác trôi: phao báo nhỏ đi
  const murky = setup.flood && loc.flood ? loc.flood.signalMul : 1
  return Math.min(1.8, setup.rig.sensitivity * setup.float.sensitivity * lazy) * murky
}

/** Hệ số nhân thời gian chờ: mồi hợp và đúng tầng thì cá tới nhanh hơn. */
export function waitFactor(attractiveness: number, hasBait: boolean, chum = 0): number {
  if (!hasBait) return 3
  // ổ đậm giữ đàn cá quanh chỗ câu: cá tới nhanh hơn, tối đa nhanh gấp đôi
  return Math.min(2.5, Math.max(0.3, (1 / Math.max(0.01, attractiveness)) * (1 - 0.5 * Math.min(1, chum))))
}
