/**
 * Mặt nước 3D: phần tính toán thuần (không đụng three), Scene3D.tsx dựng shader.
 *
 * - Mức đồ hoạ: thấp ít lớp gợn, ít vòng gợn (máy yếu, điện thoại, pin); cao nhiều lớp, có thêm lớp nhiễu bẻ vân.
 * - Gió: mỗi địa điểm, mỗi kiểu trời một sức gió và một tỉ lệ chỗ lặng (vệt nước phẳng lì xen vệt gợn lăn tăn),
 *   các vệt trôi chậm theo hướng gió; sông thì vân nước trôi theo dòng (về +x).
 * - Vòng gợn quanh phao: phao rơi xuống nước, cá rỉa, cá cắn, cá vùng vẫy lúc kéo đều thả một vòng; vòng loang ra
 *   rồi tắt dần. Một mảng nhỏ cố định (RING_SLOTS) đủ chỗ: vòng mới thay vòng cũ đã mờ nhất.
 * - Bờ: bảng khoảng cách tới mép nước (từ cùng mô tả đất với terrain.ts) cho viền bọt sáng sát bờ và vệt bóng
 *   tối dưới hàng cây bờ xa.
 * - Xả mồi mở ổ: nắm mồi bay theo đường vồng từ tay người câu ra chỗ ổ, rơi tõm thành vòng gợn; ổ còn đậm thì nước
 *   quanh đó đục đi và thỉnh thoảng sủi bọt, nhạt dần khi ổ tan.
 */
import type { WeatherLook } from '../../game/crossSection'
import type { Quality } from '../../game/prefs'
import { createRng } from '../../sim/rng'
import type { Theme } from './layout'
import { lakeLand, outline } from './terrain'

export type WaterTier = {
  /** số ô lưới mặt hồ theo bề ngang (đỉnh nhấp nhô sóng lớn) */
  segs: number
  /** số lớp sóng gợn nhỏ cộng lại trong shader */
  waves: number
  /** số vòng gợn quanh phao vẽ cùng lúc */
  rings: number
  /** thêm lớp nhiễu bẻ vân sóng cho bớt đều (tốn thêm vài phép tính mỗi điểm ảnh) */
  warp: boolean
}

export const WATER_TIERS: Record<Quality, WaterTier> = {
  low: { segs: 24, waves: 3, rings: 3, warp: false },
  medium: { segs: 64, waves: 5, rings: 4, warp: true },
  high: { segs: 128, waves: 7, rings: 6, warp: true },
}

// ---------------------------------------------------------------- gió

export type Wind = {
  /** sức gió 0..1: độ dốc gợn nhỏ ở chỗ có gió */
  strength: number
  /** ngưỡng nhiễu (0..1) dưới đó là vệt lặng; càng cao càng nhiều chỗ lặng */
  calm: number
  /** hướng gió trên mặt x–z (đã chuẩn hoá) */
  dir: [number, number]
  /** tốc độ trôi của vệt gió (m/s) */
  drift: number
  /** dòng chảy (m/s) theo +x: vân nước trôi theo */
  flow: number
}

/** hồ trong thung lũng kín gió hơn, bến sông trống trải hơn */
const SHELTER: Record<Theme, number> = { fee_pond: 0.85, river: 1, mountain: 0.7, lotus: 0.8, quarry: 0.55, amazon: 0.75 }
const WEATHER_WIND: Record<WeatherLook, { strength: number; calm: number }> = {
  sunny: { strength: 0.55, calm: 0.42 },
  cloudy: { strength: 0.7, calm: 0.36 },
  rain: { strength: 0.85, calm: 0.25 },
  storm: { strength: 1, calm: 0.12 },
  fog: { strength: 0.3, calm: 0.55 },
  flood: { strength: 0.95, calm: 0.18 },
}

export function windOf(theme: Theme, weather: WeatherLook): Wind {
  const w = WEATHER_WIND[weather]
  // gió thổi chéo từ bờ xa bên trái sang (hướng cố định, mỗi nơi lệch một chút cho khác nhau)
  const a = theme === 'river' ? 0.25 : theme === 'mountain' ? -0.5 : theme === 'lotus' ? 0.9 : theme === 'quarry' ? -0.2 : theme === 'amazon' ? 0.4 : 0.6
  return {
    strength: w.strength * SHELTER[theme],
    calm: w.calm,
    dir: [Math.cos(a), Math.sin(a)],
    drift: 0.6 + w.strength * 0.8,
    // Sông Amazon chảy chậm mà nặng; mưa lũ thì nước xiết gấp đôi (gỗ trôi nhanh hơn, riverLife.LOG_SPEED)
    flow: theme === 'river' ? 0.45 : theme === 'amazon' ? (weather === 'flood' ? 1 : 0.5) : 0,
  }
}

// ---------------------------------------------------------------- vòng gợn

/** Một vòng gợn: chỗ thả (x, z), lúc thả (giây, theo đồng hồ khung hình), độ mạnh 0..1. */
export type RingSource = { x: number; z: number; at: number; strength: number }

/** Thời gian một vòng gợn sống (s), tốc độ loang (m/s). */
export const RING_LIFE = 2.2
export const RING_SPEED = 0.55
/** Số chỗ tối đa (mức cao); mức thấp hơn chỉ dùng mấy chỗ đầu (WATER_TIERS.rings). */
export const RING_SLOTS = 6

/**
 * Vòng gợn lúc `age` giây sau khi thả: bán kính và độ dốc sóng ở đỉnh vòng. Loang ra đều, yếu dần theo thời gian
 * và theo bán kính (năng lượng trải ra vòng to hơn). Hết đời (hoặc chưa tới lúc) thì amp = 0.
 */
export function ringAt(age: number, strength: number): { radius: number; amp: number } {
  if (age < 0 || age >= RING_LIFE || strength <= 0) return { radius: 0, amp: 0 }
  const u = age / RING_LIFE
  const radius = 0.08 + age * RING_SPEED
  const fadeIn = Math.min(1, age / 0.08)
  return { radius, amp: Math.min(1, strength) * 0.55 * fadeIn * (1 - u) * (1 - u) / (1 + radius * 0.8) }
}

/** Thả một vòng mới vào mảng `slots` chỗ: dùng chỗ trống, không thì thay vòng đang mờ nhất lúc `now`. */
export function addRing(rings: RingSource[], slots: number, ring: RingSource): RingSource[] {
  const live = rings.filter((r) => ringAt(ring.at - r.at, r.strength).amp > 0)
  if (live.length < slots) return [...live, ring]
  let weakest = 0
  for (let i = 1; i < live.length; i++) if (ringAt(ring.at - live[i]!.at, live[i]!.strength).amp < ringAt(ring.at - live[weakest]!.at, live[weakest]!.strength).amp) weakest = i
  return live.map((r, i) => (i === weakest ? ring : r))
}

/**
 * Dữ liệu cho uniform của shader: mỗi chỗ [x, z, bán kính, độ dốc], chỗ thừa là 0 (shader bỏ qua). Ghi vào `out`
 * (mảng phẳng dài slots*4) để không tạo mảng mới mỗi khung hình.
 */
export function ringUniforms(rings: readonly RingSource[], now: number, out: Float32Array | number[]) {
  const slots = Math.floor(out.length / 4)
  for (let i = 0; i < slots; i++) {
    const r = rings[i]
    const { radius, amp } = r ? ringAt(now - r.at, r.strength) : { radius: 0, amp: 0 }
    out[i * 4] = r?.x ?? 0
    out[i * 4 + 1] = r?.z ?? 0
    out[i * 4 + 2] = radius
    out[i * 4 + 3] = amp
  }
  return out
}

/** Lúc kéo cá: cứ bấy nhiêu giây cá quẫy thả một vòng (vùng chạy thì dồn dập hơn), và độ mạnh của vòng. */
export function fightRing(surging: boolean): { every: number; strength: number } {
  return surging ? { every: 0.45, strength: 0.9 } : { every: 0.8, strength: 0.5 }
}

// ---------------------------------------------------------------- bờ

/** Vùng bảng khoảng cách tới bờ phủ, hệ hồ (terrain.ts; trùng mặt hồ chính trong Scene3D: rộng 160 m, sâu 70 m, tâm z = -25). */
export const SHORE_BOX = { x0: -80, x1: 80, z0: -60, z1: 10 } as const
/** Khoảng cách xa nhất ghi trong bảng (m); xa hơn coi như giữa hồ. */
export const SHORE_MAX = 6

/** Khoảng cách bình phương 1 chiều (Felzenszwalb & Huttenlocher): f là chi phí từng ô, ghi kết quả vào d. */
function edt1(f: Float64Array, n: number, d: Float64Array, v: Int32Array, zz: Float64Array) {
  let k = 0
  v[0] = 0
  zz[0] = -Infinity
  zz[1] = Infinity
  for (let q = 1; q < n; q++) {
    let sx = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
    while (sx <= zz[k]!) {
      k--
      sx = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
    }
    k++
    v[k] = q
    zz[k] = sx
    zz[k + 1] = Infinity
  }
  k = 0
  for (let q = 0; q < n; q++) {
    while (zz[k + 1]! < q) k++
    d[q] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!
  }
}

/** Chỗ này khoảng cách gần đúng (theo ô) dưới ngưỡng này thì tính lại cho đúng (viền bọt cần sắc nét). */
const EXACT_NEAR = 2.5

/**
 * Bảng khoảng cách tới mép nước (hệ hồ: giống nhau ở mọi chỗ ngồi), w × h ô, mỗi ô một byte (0 = sát bờ hay trên bờ, 255 = cách bờ SHORE_MAX m trở
 * lên). Hàng 0 ở z0 (bờ xa), cột 0 ở x0. Tính một lần lúc vào cảnh, vài ms: đánh dấu ô đất, biến đổi khoảng cách
 * Euclid theo ô cho cả bảng, rồi tính đúng từng ô sát bờ (dải viền bọt) theo viền đất.
 */
export function shoreField(theme: Theme, w: number, h: number): Uint8Array {
  const { x0, x1, z0, z1 } = SHORE_BOX
  const cw = (x1 - x0) / w
  const ch = (z1 - z0) / h
  const polys = lakeLand(theme).map(outline)
  const boxes = polys.map((pts) => [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))] as const)
  const inside = (x: number, z: number) => polys.some((pts, k) => x >= boxes[k]![0] && x <= boxes[k]![1] && z >= boxes[k]![2] && z <= boxes[k]![3] && inPolygon(pts, x, z))
  // bình phương khoảng cách (đơn vị: ô) tới ô đất gần nhất; ô vuông nên dùng cạnh ô lớn hơn cho an toàn
  const big = 1e12
  const grid = new Float64Array(w * h)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) grid[j * w + i] = inside(x0 + (i + 0.5) * cw, z0 + (j + 0.5) * ch) ? 0 : big
  const n = Math.max(w, h)
  const f = new Float64Array(n)
  const d = new Float64Array(n)
  const v = new Int32Array(n)
  const zz = new Float64Array(n + 1)
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) f[j] = grid[j * w + i]!
    edt1(f, h, d, v, zz)
    for (let j = 0; j < h; j++) grid[j * w + i] = d[j]!
  }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) f[i] = grid[j * w + i]!
    edt1(f, w, d, v, zz)
    for (let i = 0; i < w; i++) grid[j * w + i] = d[i]!
  }
  const cell = Math.max(cw, ch)
  const out = new Uint8Array(w * h)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const g = grid[j * w + i]!
      if (g === 0) continue // ô đất
      // tâm ô nước cách tâm ô đất gần nhất chừng ấy; mép đất nằm đâu đó giữa hai tâm
      let m = Math.sqrt(g) * cell - cell / 2
      if (m < EXACT_NEAR) m = edgeDistance(polys, x0 + (i + 0.5) * cw, z0 + (j + 0.5) * ch)
      out[j * w + i] = Math.round((Math.max(0, Math.min(SHORE_MAX, m)) / SHORE_MAX) * 255)
    }
  }
  return out
}

/** Khoảng cách từ điểm (đang ở dưới nước) tới viền mảnh đất gần nhất: cùng kết quả với shoreDistance của terrain.ts. */
function edgeDistance(polys: readonly (readonly (readonly [number, number])[])[], x: number, z: number) {
  let best = Infinity
  for (const pts of polys) {
    for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
      const [ax, az] = pts[b]!
      const [bx, bz] = pts[a]!
      const dx = bx - ax
      const dz = bz - az
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz))
    }
  }
  return best
}

function inPolygon(pts: readonly (readonly [number, number])[], x: number, z: number) {
  let c = false
  for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
    const xa = pts[a]![0]
    const za = pts[a]![1]
    const xb = pts[b]![0]
    const zb = pts[b]![1]
    if (za > z !== zb > z && x < ((xb - xa) * (z - za)) / (zb - za) + xa) c = !c
  }
  return c
}

// ---------------------------------------------------------------- xả mồi

/** Xả đáy: ba viên to ném tay (mọi mức đồ hoạ). */
export const CHUM_BED_BALLS = 3
/** Thời gian một viên bay (s); các viên rời tay so le nhau tới CHUM_SPREAD_S. */
export const CHUM_FLIGHT_S = 0.95
const CHUM_SPREAD_S = 0.3

/** Một viên mồi: rời tay sau `delay` giây, rơi xuống (x, z), vồng cao `arc` m. */
export type ChumBall = { delay: number; land: [number, number]; arc: number }

/** Các viên của một lần xả: rải quanh chỗ xả `target` (x, z) trong vòng chừng 0,6 m. Tất định theo `seed`. */
export function chumBalls(n: number, target: readonly [number, number], seed: number): ChumBall[] {
  const rng = createRng(seed)
  return Array.from({ length: n }, () => {
    const a = rng() * Math.PI * 2
    const r = Math.sqrt(rng()) * 0.6
    return { delay: rng() * CHUM_SPREAD_S, land: [target[0] + Math.cos(a) * r, target[1] + Math.sin(a) * r * 0.7], arc: 0.9 + rng() * 0.5 }
  })
}

/**
 * Viên mồi lúc `since` giây sau khi xả, ném từ tay `from`: chưa rời tay, đang bay (đường vồng), hay đã chạm nước
 * (`landedFor`: chạm nước được bao lâu).
 */
export function chumBallAt(from: readonly [number, number, number], b: ChumBall, since: number): { state: 'wait' | 'air' | 'landed'; pos: [number, number, number]; landedFor: number } {
  const u = (since - b.delay) / CHUM_FLIGHT_S
  if (u < 0) return { state: 'wait', pos: [from[0], from[1], from[2]], landedFor: 0 }
  if (u >= 1) return { state: 'landed', pos: [b.land[0], 0, b.land[1]], landedFor: (u - 1) * CHUM_FLIGHT_S }
  return {
    state: 'air',
    pos: [from[0] + (b.land[0] - from[0]) * u, from[1] * (1 - u) + b.arc * 4 * u * (1 - u), from[2] + (b.land[1] - from[2]) * u],
    landedFor: 0,
  }
}

/**
 * Vệt nước đục quanh ổ theo độ đậm của ổ (0..1): to dần khi ổ đậm, nhạt dần khi ổ tan. Ổ đáy (thảm mồi dưới sâu):
 * vệt rộng mà nhạt. Cột sương (đứng tới gần mặt): vệt hẹp mà đậm.
 */
export function chumCloud(level: number, mode: 'bottom' | 'column' = 'bottom'): { radius: number; amount: number } {
  const l = Math.max(0, Math.min(1, level))
  if (l <= 0) return { radius: 0, amount: 0 }
  return mode === 'bottom' ? { radius: 1.4 + l * 1.6, amount: Math.min(0.7, l * 1.2) } : { radius: 0.55 + l * 0.6, amount: Math.min(1, l * 2) }
}

/** Ổ đáy còn đậm thì thỉnh thoảng sủi bọt (cá xúm vào ăn): cứ chừng bấy nhiêu giây một bọt; ổ tan hẳn thì không. */
export function chumBubbleEvery(level: number): number {
  return level < 0.03 ? Infinity : 0.6 + 2.4 * (1 - Math.min(1, level))
}

// ---------------------------------------------------------------- mực nước (mưa lũ)

/**
 * Mực nước đang vẽ, cao hơn WATER_Y bao nhiêu (m): 0 ngày thường, riverLife.FLOOD_RISE ngày mưa lũ. Scene3D đặt lúc
 * đổi thời tiết; mặt nước, phao, dây, kẻ trộm dưới nước (cá sấu) đọc trong useFrame để nổi đúng mặt nước dâng.
 */
export const WATER_LEVEL = { y: 0 }

/** Một vật đang ở độ cao y (ở mực nước thường) được nâng thêm bao nhiêu theo nước dâng: dưới nước nâng hết, lên tới mặt bờ (bankY) thì thôi. */
export function liftAt(y: number, bankY: number, rise: number): number {
  return rise * Math.min(1, Math.max(0, (bankY - y) / 0.1))
}
