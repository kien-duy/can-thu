/**
 * Cảnh nền trên Sông Amazon (chỉ để ngắm, không đụng sim): khúc gỗ trôi theo dòng, cá sấu bơi qua bơi lại ngoài xa,
 * và thỉnh thoảng một con thú ra mép bờ bên kia uống nước rồi vào rừng (khỉ, hươu, báo đốm, chuột lang nước, heo vòi).
 * Hàm thuần, tất định theo thời gian (như sinh vật ghé ở sim/wildlife.ts nhưng không cần rng của lượt câu): ai mở cùng
 * lúc cũng thấy như nhau, mở lại trang vẫn đúng chỗ. Cảnh 3D (ui/scene3d/amazon3d.tsx) và mặt cắt 2D
 * (ui/River2D.tsx) chỉ đặt hình theo đây.
 *
 * Toạ độ 3D ở hệ nhìn của chỗ ngồi (terrain.ts: người câu ở gần (0, 1,5), mặt sông trải về z âm). Mọi làn của gỗ trôi
 * và cá sấu nằm xa hơn hành lang dây và phao (layout.ts CORRIDOR, tới z = -16), nên không bao giờ cắt ngang dây.
 */

/** Mưa lũ: mặt nước dâng cao hơn ngày thường chừng này (m), cảnh 3D nâng mặt nước, phao, dây theo. */
export const FLOOD_RISE = 0.14

/** Làn gần nhất của gỗ trôi, cá sấu (hệ nhìn): xa hơn đầu hành lang dây và phao (z = -16) một chút. */
export const LANE_NEAR = -17.5

const frac = (v: number) => v - Math.floor(v)
const wrap = (v: number, lo: number, hi: number) => lo + ((((v - lo) % (hi - lo)) + (hi - lo)) % (hi - lo))
const clamp01 = (u: number) => Math.min(1, Math.max(0, u))
const smooth = (u: number) => {
  const x = clamp01(u)
  return x * x * (3 - 2 * x)
}

// ---------------------------------------------------------------- gỗ trôi

export interface DriftLog {
  x: number
  z: number
  /** hướng thân gỗ (rad quanh trục đứng; 0 = dọc trục z) */
  ry: number
  /** dài (m) */
  len: number
  /** nhấp nhô lên xuống (m) */
  bob: number
}

/** Số khúc gỗ: mưa lũ nhiều gấp đôi; máy yếu bớt. */
export function logCount(flood: boolean, low: boolean): number {
  return flood ? (low ? 4 : 7) : low ? 2 : 4
}

/** Tốc độ trôi (m/s) ngày thường và ngày lũ (nước lũ chảy xiết). */
export const LOG_SPEED = { normal: 0.35, flood: 0.95 } as const
/** Gỗ trôi trong khoảng x này (hệ nhìn) rồi vòng lại từ đầu kia (ngoài khung hình, khuất sau sương xa). */
export const LOG_SPAN: readonly [number, number] = [-44, 44]

/**
 * Các khúc gỗ lúc `el` giây (đồng hồ cảnh). dir: chiều dòng chảy trong hệ nhìn (+1: sang phải). zFar: làn xa nhất
 * (gần bờ bên kia chừng 3 m). calm (giảm chuyển động): trôi chậm hẳn, không nhấp nhô.
 */
export function driftLogs(el: number, n: number, flood: boolean, dir: 1 | -1, zFar: number, calm = false): DriftLog[] {
  const speed = (flood ? LOG_SPEED.flood : LOG_SPEED.normal) * (calm ? 0.35 : 1)
  const span = LOG_SPAN[1] - LOG_SPAN[0]
  const far = Math.min(LANE_NEAR - 2, zFar)
  return Array.from({ length: n }, (_, i) => {
    const r1 = frac(i * 0.618 + 0.13)
    const r2 = frac(i * 0.371 + 0.57)
    const z = LANE_NEAR + (far - LANE_NEAR) * frac(i * 0.427 + 0.21)
    const v = speed * (0.8 + 0.4 * r1)
    const x = wrap(LOG_SPAN[0] + r2 * span + el * v * dir, LOG_SPAN[0], LOG_SPAN[1])
    return {
      x,
      z,
      // thân gỗ nằm gần dọc dòng chảy, xoay chầm chậm
      ry: Math.PI / 2 + Math.sin(el * 0.07 + i * 1.9) * 0.35 + (r1 - 0.5) * 0.6,
      len: 1.6 + r2 * 1.8,
      bob: calm ? 0 : Math.sin(el * (flood ? 2.1 : 1.3) + i * 2.3) * (flood ? 0.035 : 0.018),
    }
  })
}

// ---------------------------------------------------------------- cá sấu bơi (cảnh nền, không phải kẻ trộm)

export interface SwimCaiman {
  x: number
  z: number
  /** hướng bơi (rad, 0 = +z; ±π/2 = dọc trục x) */
  ry: number
  /** 0 = nổi (lưng, mắt trên mặt nước), 1 = lặn hẳn */
  dive: number
}

/** Cá sấu bơi qua lại giữa hai đầu này (hệ nhìn), tốc độ (m/s). */
export const CAIMAN_SWIM = { x0: -20, x1: 20, speed: 0.45 } as const

/**
 * Cá sấu bơi qua bơi lại ngoài xa lúc `el` giây: mỗi con một làn, tới đầu làn thì lặn xuống, quay đầu, nổi lên bơi
 * ngược lại. calm: bơi chậm, không lặn (quay đầu tại chỗ).
 */
export function swimmingCaimans(el: number, n: number, zFar: number, calm = false): SwimCaiman[] {
  const span = CAIMAN_SWIM.x1 - CAIMAN_SWIM.x0
  const far = Math.min(LANE_NEAR - 2, zFar)
  return Array.from({ length: n }, (_, i) => {
    const z = LANE_NEAR - 1.5 + (far - LANE_NEAR + 1.5) * ((i + 0.5) / Math.max(1, n)) * 0.9
    const speed = CAIMAN_SWIM.speed * (calm ? 0.45 : 1) * (0.85 + 0.3 * frac(i * 0.618))
    const s = wrap(el * speed + span * (0.3 + i * 0.77), 0, 2 * span)
    const out = s < span
    const along = out ? s : 2 * span - s
    const x = CAIMAN_SWIM.x0 + along
    const toEnd = Math.min(along, span - along)
    return { x, z, ry: out ? Math.PI / 2 : -Math.PI / 2, dive: calm ? 0 : 1 - smooth(toEnd / 2.5) }
  })
}

// ---------------------------------------------------------------- thú ra bờ bên kia

export type FarAnimal = 'monkey' | 'deer' | 'jaguar' | 'capybara' | 'tapir'
export const FAR_ANIMALS: readonly FarAnimal[] = ['monkey', 'deer', 'jaguar', 'capybara', 'tapir']

/** Mỗi khung giờ dài chừng này (giờ thật) có nhiều nhất một con ra bờ. */
export const FAR_SLOT_MS = 4 * 60_000
/** Xác suất một khung có thú (trung bình vài phút một lần). */
export const FAR_CHANCE = 0.6
/** Một lượt ra bờ dài bao lâu (ms). */
export const FAR_LEN_MS: readonly [number, number] = [35_000, 55_000]

function hash(n: number): number {
  let h = (n | 0) ^ 0x9e3779b9
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * Thú nào ra bờ theo giờ: khỉ, hươu ban ngày; báo đốm, heo vòi hay ra lúc chạng vạng và đêm; chuột lang nước lúc nào
 * cũng có. Trọng số tương đối.
 */
export function farWeights(hour: number): Record<FarAnimal, number> {
  const h = ((Math.floor(hour) % 24) + 24) % 24
  const night = h < 5 || h >= 19
  const dusk = (h >= 5 && h < 7) || (h >= 17 && h < 19)
  if (night) return { monkey: 0, deer: 0.5, jaguar: 2, capybara: 1.5, tapir: 2 }
  if (dusk) return { monkey: 1, deer: 2, jaguar: 1.5, capybara: 2, tapir: 1.5 }
  return { monkey: 3, deer: 2, jaguar: 0.6, capybara: 2, tapir: 0.7 }
}

export interface FarVisit {
  kind: FarAnimal
  /** lúc ra khỏi bìa rừng (ms, giờ thật) */
  at: number
  untilMs: number
  /** chỗ ra mép nước (x, hệ nhìn) */
  x: number
  /** đi từ bên nào ra (1: từ phải sang trái) */
  side: 1 | -1
}

/** Lượt ra bờ của khung giờ chứa `ms` (có thể chưa tới hoặc đã qua), null nếu khung đó không có thú. */
export function farVisitInSlot(ms: number, hourOf: (ms: number) => number): FarVisit | null {
  const slot = Math.floor(ms / FAR_SLOT_MS)
  if (hash(slot * 4 + 1) >= FAR_CHANCE) return null
  const untilMs = FAR_LEN_MS[0] + (FAR_LEN_MS[1] - FAR_LEN_MS[0]) * hash(slot * 4 + 2)
  const at = slot * FAR_SLOT_MS + (FAR_SLOT_MS - untilMs) * hash(slot * 4 + 3)
  const w = farWeights(hourOf(at))
  const total = FAR_ANIMALS.reduce((s, k) => s + w[k], 0)
  let pick = hash(slot * 4 + 4) * total
  let kind: FarAnimal = 'capybara'
  for (const k of FAR_ANIMALS) {
    if (pick < w[k]) {
      kind = k
      break
    }
    pick -= w[k]
  }
  const r = hash(slot * 7 + 5)
  return { kind, at, untilMs, x: -5 + r * 10, side: hash(slot * 7 + 6) < 0.5 ? 1 : -1 }
}

/** Thú đang ở bờ bên kia lúc `ms` (null nếu không có), kèm tiến độ p (0..1). */
export function farVisitAt(ms: number, hourOf: (ms: number) => number): (FarVisit & { p: number }) | null {
  const v = farVisitInSlot(ms, hourOf)
  if (!v || ms < v.at || ms >= v.at + v.untilMs) return null
  return { ...v, p: (ms - v.at) / v.untilMs }
}

export type FarAction = 'walk' | 'drink' | 'look'
export interface FarPose {
  x: number
  /** lùi vào bờ so với mép nước (m, ≥ 0): 0 là sát mép nước */
  back: number
  /** hướng mặt (rad, 0 = +z: quay về phía người câu) */
  ry: number
  action: FarAction
  /** 0..1: hiện dần lúc ra khỏi bìa rừng, mờ dần lúc vào */
  alpha: number
}

/** Bìa rừng cách mép nước chừng này (m): thú ra từ đây, vào lại đây. */
export const FOREST_BACK = 4.5
/** Uống nước: đứng lùi sau mép nước chừng này (m), cúi đầu xuống nước. */
export const DRINK_BACK = 0.45

/**
 * Dáng của thú ở tiến độ p: 25 % đầu đi chéo từ bìa rừng ra mép nước, rồi đứng uống nước (khỉ: ngồi ngó quanh; báo đốm
 * đi dọc mép nước một đoạn trước khi cúi uống), 20 % cuối quay vào rừng. calm: đứng yên ở mép nước, chỉ hiện dần và
 * mờ dần, không đi.
 */
export function farPose(v: Pick<FarVisit, 'kind' | 'x' | 'side'>, p: number, calm = false): FarPose {
  const inU = smooth(p / 0.25)
  const outU = smooth((p - 0.8) / 0.2)
  const fade = Math.min(smooth(p / 0.06), 1 - smooth((p - 0.94) / 0.06))
  const dx = v.side * 3
  if (calm) return { x: v.x, back: DRINK_BACK, ry: 0, action: v.kind === 'monkey' ? 'look' : p > 0.3 && p < 0.75 ? 'drink' : 'look', alpha: fade }
  // báo đốm: ra mép nước rồi đi dọc mép một đoạn (25–45 %), sau đó mới cúi uống
  const prowl = v.kind === 'jaguar' ? smooth((p - 0.25) / 0.2) * -v.side * 2 : 0
  const x = v.x + dx * (1 - inU) + prowl + dx * outU * 0.6
  const back = DRINK_BACK + (FOREST_BACK - DRINK_BACK) * (1 - inU + outU)
  const walking = p < 0.25 || p > 0.8 || (v.kind === 'jaguar' && p < 0.45)
  let ry = 0
  if (p < 0.25) ry = Math.atan2(-v.side * 3, FOREST_BACK) // đi ra: chéo về phía mép nước (về +z)
  else if (p > 0.8) ry = Math.PI + Math.atan2(-v.side * 1.8, FOREST_BACK) // quay lưng vào rừng
  else if (v.kind === 'jaguar' && p < 0.45) ry = -v.side * (Math.PI / 2)
  // đứng uống, ngó quanh: xoay nghiêng gần ngang bờ cho người câu thấy dáng con thú (nhìn thẳng mặt thì khó nhận ra)
  else ry = v.side * 1.1
  const action: FarAction = walking ? 'walk' : v.kind === 'monkey' ? 'look' : p < 0.72 ? 'drink' : 'look'
  return { x, back, ry, action, alpha: fade }
}

// ---------------------------------------------------------------- mặt cắt 2D

export interface River2DItem {
  /** vị trí ngang trên mặt nước 2D, 0 = mép bờ người câu, 1 = mép phải khung (có thể ra ngoài 0..1 lúc trôi khuất) */
  u: number
  /** cỡ tương đối (làn xa nhỏ hơn) */
  size: number
  /** gỗ: dài (m); cá sấu: hướng bơi (1: sang phải) */
  len: number
  face: 1 | -1
  /** cá sấu: 0 nổi, 1 lặn hẳn; gỗ: luôn 0 */
  dive: number
  bob: number
}

/**
 * Gỗ trôi và cá sấu trên mặt cắt 2D: cùng nhịp với cảnh 3D (cùng hàm, cùng đồng hồ) nhưng chiếu lên một đường mặt
 * nước. Làn càng xa thì vẽ càng nhỏ. Mưa lũ: nhiều gỗ hơn, trôi nhanh hơn (như 3D).
 */
export function river2d(el: number, flood: boolean, low: boolean, calm = false): { logs: River2DItem[]; caimans: River2DItem[] } {
  const zFar = -32
  const depth = (z: number) => 1 - 0.45 * Math.min(1, Math.max(0, (LANE_NEAR - z) / (LANE_NEAR - zFar)))
  const logs = driftLogs(el, logCount(flood, low), flood, 1, zFar, calm).map((l) => ({
    // cả làn trải hết khung 2D (gỗ vòng lại ở hai đầu khuất ngoài mép)
    u: (l.x - LOG_SPAN[0]) / (LOG_SPAN[1] - LOG_SPAN[0]),
    size: depth(l.z),
    len: l.len,
    face: 1 as const,
    dive: 0,
    bob: l.bob,
  }))
  const caimans = swimmingCaimans(el, low ? 1 : 2, zFar, calm).map((c) => ({
    u: (c.x - CAIMAN_SWIM.x0) / (CAIMAN_SWIM.x1 - CAIMAN_SWIM.x0),
    size: depth(c.z),
    len: 2.2,
    face: (c.ry > 0 ? 1 : -1) as 1 | -1,
    dive: c.dive,
    bob: 0,
  }))
  return { logs, caimans }
}
