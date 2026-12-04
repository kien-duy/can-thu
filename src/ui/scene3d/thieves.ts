/**
 * Kẻ trộm cá trong cảnh 3D (sim/thieves.ts) và vịt bơi cho đẹp: đường đi, dáng theo thời gian, hàm thuần (Scene3D chỉ
 * đặt hình theo đây; thieves.test.ts kiểm chân luôn trên đất, vịt luôn trên nước). Hệ nhìn của chỗ ngồi (terrain.ts):
 * người câu ở gần (0, 1,5), mép nước z = 1, thùng cá cạnh ghế ở ICE_BOX.
 *
 * - Mèo, gấu, gấu mèo đi dọc bờ gần từ bên phải (hoặc trái, nếu bên phải là nước) tới cạnh thùng; cò bay từ mặt hồ
 *   trước mặt sà xuống mép nước cạnh thùng; cá sấu (Sông Amazon) nổi lên từ nước trước mặt bên phải, bò chậm lên bậc
 *   câu tới cạnh thùng (đầu sát thùng, đuôi còn quét về phía nước).
 * - Bị đuổi: quay đầu chạy (bay) đi rồi mờ dần. Lấy được cá: cúi vào thùng, ngậm (cầm) con cá đúng màu loài bị lấy
 *   rồi chạy đi: mèo chạy dọc bờ, cò vỗ cánh bay lên xa dần trên mặt hồ, gấu lạch bạch đi nặng nề, gấu mèo lủi nhanh,
 *   cá sấu ngậm cá trườn xuống nước rồi chìm dần (bị đuổi: quẫy đuôi trườn nhanh xuống nước, lặn mất).
 *   Thùng khoá chống được (hay thùng hết cá): cào cào một lúc rồi bỏ đi thong thả. Giảm chuyển động: đứng yên mờ dần.
 * - Lúc có kẻ trộm (cả lúc chạy đi, thiefCamera), góc ngồi câu lùi lên cao cho thấy cả thùng cá lẫn phao (THIEF_EYE,
 *   Scene3D defaultPose); cá rỉa, cá cắn, trận kéo vẫn được ưu tiên như cũ.
 */
import type { Phase, WaitStatus } from '../../sim/game'
import { type ThiefRun, thiefOnStage, thiefPhase } from '../../sim/thieves'
import { fishLook, type FishTint } from './fish'
import { CORRIDOR, ICE_BOX } from './layout'
import { groundAt, NEAR_BANK_Y, type SeatKind, surfaceAt, type Theme, WATER_Y } from './terrain'

export type ThiefLook = 'meo' | 'co' | 'gau' | 'gau_meo' | 'ca_sau'
export const THIEF_LOOKS: readonly ThiefLook[] = ['meo', 'co', 'gau', 'gau_meo', 'ca_sau']
/** Kẻ trộm từ dưới nước lên (cá sấu): xuất hiện, bỏ đi ở dưới nước, không đi trên đất suốt đường. */
export const FROM_WATER: readonly ThiefLook[] = ['ca_sau']
export const isThiefLook = (v: string): v is ThiefLook => (THIEF_LOOKS as readonly string[]).includes(v)

/** Góc ngồi câu lúc có kẻ trộm: lùi ra sau, lên cao, ngó xuống bên phải cho thấy thùng cá (vẫn thấy phao). */
export const THIEF_EYE: readonly [number, number, number] = [2.3, 3.5, 5.2]
export const THIEF_LOOK_AT: readonly [number, number, number] = [1, 0, -0.6]

/** Nửa thân (m), cho chỗ đứng cạnh thùng không chạm thùng. */
const HALF: Record<ThiefLook, number> = { meo: 0.22, co: 0.18, gau: 0.75, gau_meo: 0.28, ca_sau: 0.12 }
/** Cá sấu nổi: lưng ngang mặt nước, thân chìm chừng này (m); chìm hẳn khi lặn mất. */
export const CAIMAN_FLOAT = -0.06
export const CAIMAN_DIVE = 0.45
/** Mõm cá sấu dài chừng này (m) tính từ gốc model (sau đầu). */
export const CAIMAN_SNOUT = 0.48

type P3 = readonly [number, number, number]
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const clamp01 = (u: number) => Math.min(1, Math.max(0, u))
const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

export type Ground3 = (x: number, z: number) => number
/** Mặt đất ở (x, z) hệ nhìn; chỗ nước thì lấy mặt bậc câu (con vật không đi xuống nước). Cá sấu: dưới nước thì nổi ngang mặt nước. */
export function thiefGround(theme: Theme, seat: SeatKind, kind?: ThiefLook): Ground3 {
  if (kind === 'ca_sau') return (x, z) => (groundAt(theme, x, z, seat).kind === 'water' ? WATER_Y + CAIMAN_FLOAT : surfaceAt(theme, x, z, seat))
  return (x, z) => Math.max(NEAR_BANK_Y, surfaceAt(theme, x, z, seat))
}

/** Chỗ đứng cạnh thùng của con thứ i trong đợt (đợt đông thì đứng quây quanh thùng). */
export function boxSpot(kind: ThiefLook, i: number): [number, number] {
  const right = ICE_BOX.x + ICE_BOX.w / 2 + HALF[kind] + 0.05
  const spots: [number, number][] = [
    [right, ICE_BOX.z],
    [ICE_BOX.x + 0.1, ICE_BOX.z + ICE_BOX.d / 2 + HALF[kind] + 0.05],
    [right + 0.15, ICE_BOX.z - 0.35],
    [right + 0.25, ICE_BOX.z + 0.45],
  ]
  const s = spots[i % spots.length]!
  // cò đứng ở mép nước trước thùng (lội được)
  if (kind === 'co') return [s[0] + 0.1, Math.min(s[1], 1.1) - i * 0.1]
  // cá sấu bò từ nước lên (gốc model ở sau đầu, mõm dài CAIMAN_SNOUT): đứng chéo, mõm chạm cạnh phải thùng, thân và
  // đuôi chĩa về phía nước; con sau nằm xa thùng hơn dọc mép bậc câu
  if (kind === 'ca_sau') return [ICE_BOX.x + ICE_BOX.w / 2 + 0.48 + i * 0.6, 1.08 + (i % 2) * 0.25]
  return s
}

/** Chỗ xuất hiện (và chạy về): bờ gần bên phải nếu đó là đất, không thì bên trái; cò bay từ mặt hồ trước mặt. */
export function thiefStart(kind: ThiefLook, theme: Theme, seat: SeatKind, i: number): P3 {
  if (kind === 'co') return [-3 - i * 0.8, 3.4, -6 - i]
  // cá sấu: nổi lên ở mặt nước trước mặt bên phải (ngoài hành lang dây và phao), bò thẳng vào bậc câu
  if (kind === 'ca_sau') return [2.4 + i * 0.6, WATER_Y + CAIMAN_FLOAT, -2.6 - i * 0.5]
  // dọc mép nước trước mặt camera trước (thấy rõ cả đường đi), xa bờ hơn nếu chỗ đó không có đất
  for (const x of [6, -6, 4.5, -4.5]) {
    for (const z of [1.35, 1.8, 2.4]) {
      const zz = z + (i % 2) * 0.3
      if (pathOnLand(theme, seat, [x, zz], boxSpot(kind, i))) return [x, 0, zz]
    }
  }
  return [6, 0, 1.8 + (i % 2) * 0.3]
}

/** Đường thẳng từ a tới b toàn đất (bài kiểm tra và chọn phía xuất hiện). */
export function pathOnLand(theme: Theme, seat: SeatKind, a: readonly [number, number], b: readonly [number, number]): boolean {
  for (let k = 0; k <= 12; k++) {
    const u = k / 12
    if (groundAt(theme, lerp(a[0], b[0], u), lerp(a[1], b[1], u), seat).kind !== 'land') return false
  }
  return true
}

export type ThiefAction = 'walk' | 'run' | 'fiddle' | 'grab' | 'fly' | 'stand'
export interface ThiefPose {
  x: number
  y: number
  z: number
  /** hướng mặt (đầu model hướng +z) */
  ry: number
  action: ThiefAction
  /** đang ngậm (cầm) cá */
  carry: boolean
  /** 0..1, nhỏ dần lúc đi khuất */
  scale: number
  /** 0..1, mờ dần lúc đi khuất (giảm chuyển động: chỉ mờ, không chạy) */
  alpha: number
  /** cò: đang bay (vỗ cánh) */
  flying: boolean
}

const heading = (ax: number, az: number, bx: number, bz: number) => Math.atan2(bx - ax, bz - az)

/** Dáng lúc đang tới (chưa bị đuổi, chưa lấy cá) ở thời điểm t. */
function comingPose(r: ThiefRun, t: number, start: P3, end: readonly [number, number], ground: Ground3, kind: ThiefLook): ThiefPose {
  const u = clamp01((t - r.spawnAt) / Math.max(1, r.arriveAt - r.spawnAt))
  if (kind === 'ca_sau') {
    // nổi lên từ dưới nước (20 % đầu), rồi bò chậm vào bờ tới cạnh thùng
    const rise = ease(clamp01(u / 0.2))
    const x = lerp(start[0], end[0], u)
    const z = lerp(start[2], end[1], u)
    const y = ground(x, z) - (1 - rise) * CAIMAN_DIVE
    // 15 % cuối: xoay mõm vào thùng
    const path = heading(start[0], start[2], end[0], end[1])
    const atBox = heading(end[0], end[1], ICE_BOX.x, ICE_BOX.z)
    const ry = lerp(path, atBox, ease(clamp01((u - 0.85) / 0.15)))
    return { x, y, z, ry, action: u >= 1 ? 'fiddle' : 'walk', carry: false, scale: 1, alpha: Math.min(1, 0.25 + rise), flying: false }
  }
  const x = lerp(start[0], end[0], u)
  const z = lerp(start[2], end[1], u)
  if (kind === 'co') {
    // bay vồng từ trên mặt hồ xuống, 85 % đầu bay, rồi đáp
    const y = u < 1 ? lerp(start[1], ground(end[0], end[1]), ease(u)) + Math.sin(Math.PI * u) * 0.8 : ground(end[0], end[1])
    return { x, y, z, ry: u < 1 ? heading(start[0], start[2], end[0], end[1]) : -Math.PI / 2, action: u < 0.92 ? 'fly' : 'fiddle', carry: false, scale: 1, alpha: 1, flying: u < 0.92 }
  }
  if (u >= 1) return { x: end[0], y: ground(end[0], end[1]), z: end[1], ry: heading(end[0], end[1], ICE_BOX.x, ICE_BOX.z), action: 'fiddle', carry: false, scale: 1, alpha: 1, flying: false }
  return { x, y: ground(x, z), z, ry: heading(start[0], start[2], end[0], end[1]), action: 'walk', carry: false, scale: 1, alpha: 1, flying: false }
}

/** Cò bay đi: vòng lên cao, ra xa trên mặt hồ (vẫn trong khung hình góc kẻ trộm phần lớn đường bay). */
const HERON_AWAY: P3 = [1.6, 1.5, -6]
/** Phần đường về chỗ xuất hiện mà mỗi loài chạy được trong lúc chạy đi (gấu chậm, gấu mèo lủi nhanh) */
const FLEE_REACH: Record<ThiefLook, number> = { meo: 0.85, co: 1, gau: 0.75, gau_meo: 0.9, ca_sau: 1 }
/** Dáng đi lúc chạy: nhịp bước (rad/giây) và độ nhún (m) */
export const GAIT: Record<ThiefLook, { walk: number; run: number; bob: number }> = {
  meo: { walk: 8, run: 15, bob: 0.03 },
  co: { walk: 6, run: 6, bob: 0 },
  gau: { walk: 5, run: 6, bob: 0.09 },
  gau_meo: { walk: 9, run: 22, bob: 0.02 },
  // cá sấu: bò chậm, thân sát đất, không nhún
  ca_sau: { walk: 3, run: 7, bob: 0 },
}

/**
 * Dáng của một kẻ trộm lúc t (null = chưa hiện ra hay đã đi khuất). `i`: thứ tự trong đợt (chỗ đứng quanh thùng).
 * calm (giảm chuyển động): lúc đi khỏi thì đứng yên mờ dần thay vì chạy.
 */
export function thiefPose(r: ThiefRun, t: number, i: number, theme: Theme, seat: SeatKind, calm = false): ThiefPose | null {
  if (!isThiefLook(r.kind) || t < r.spawnAt) return null
  const kind = r.kind
  const ground = thiefGround(theme, seat, kind)
  const start = thiefStart(kind, theme, seat, i)
  const end = boxSpot(kind, i)
  const ph = thiefPhase(r, t)
  if (ph.phase === 'coming' || r.actedAt === undefined) return comingPose(r, t, start, end, ground, kind)
  if (ph.phase === 'gone') return null
  const from = comingPose(r, r.actedAt, start, end, ground, kind)
  const carry = r.state === 'stealing'
  // lấy cá: cúi vào thùng; chịu thua: cào thùng
  if (ph.phase === 'grab') return { ...from, action: r.state === 'stealing' ? 'grab' : 'fiddle', carry: false, scale: 1, alpha: 1, flying: false }
  const u = ph.u
  if (calm) return { ...from, action: 'stand', carry, scale: 1, alpha: 1 - u, flying: false }
  const alpha = 1 - ease(clamp01((u - 0.8) / 0.2))
  if (kind === 'co') {
    // vỗ cánh lấy đà lên trước, rồi mới lướt ra xa
    const up = ease(u)
    const out = u
    const x = lerp(from.x, HERON_AWAY[0], out)
    const z = lerp(from.z, HERON_AWAY[2], out)
    return { x, y: lerp(from.y, HERON_AWAY[1], up), z, ry: heading(from.x, from.z, HERON_AWAY[0], HERON_AWAY[2]), action: 'fly', carry, scale: 1, alpha, flying: true }
  }
  if (kind === 'ca_sau') {
    // trườn lùi về chỗ nổi lên (quay đầu ra nước), tới nước thì chìm dần rồi lặn mất; bị đuổi thì trườn nhanh hơn
    const fast = r.state === 'fleeing'
    const v = fast ? ease(clamp01(u / 0.7)) : ease(clamp01(u / 0.8))
    const x = lerp(from.x, start[0], v)
    const z = lerp(from.z, start[2], v)
    const sink = ease(clamp01((u - (fast ? 0.55 : 0.65)) / 0.35)) * CAIMAN_DIVE
    return { x, y: ground(x, z) - sink, z, ry: heading(from.x, from.z, start[0], start[2]), action: r.state === 'failed' ? 'walk' : 'run', carry, scale: 1, alpha, flying: false }
  }
  // chạy về phía chỗ xuất hiện: tăng tốc từ chỗ đứng (u²) cho thấy rõ lúc quay đầu bỏ chạy
  const reach = FLEE_REACH[kind]
  const tx = lerp(from.x, start[0], reach)
  const tz = lerp(from.z, start[2], reach)
  const v = r.state === 'failed' ? ease(u) : u * (2 - u) * 0.35 + u * u * 0.65
  const x = lerp(from.x, tx, v)
  const z = lerp(from.z, tz, v)
  return { x, y: ground(x, z), z, ry: heading(from.x, from.z, tx, tz), action: r.state === 'failed' ? 'walk' : 'run', carry, scale: 1, alpha, flying: false }
}

/**
 * Camera có giữ góc kẻ trộm (THIEF_EYE) không: khi còn kẻ trộm đang tới hay đang chạy đi (sim thiefOnStage, tối đa
 * HOLD_CAP_MS sau lúc con cuối bắt đầu chạy). Cá rỉa, cá cắn, trận kéo cá luôn được ưu tiên ngay: kẻ trộm chạy đi
 * ngoài khung hình cũng được, không bao giờ để người chơi lỡ con cá.
 */
export function thiefCamera(runs: readonly ThiefRun[], t: number, phase: Phase, wait: WaitStatus | undefined, calm = false): boolean {
  if (phase === 'fighting' || phase === 'landable') return false
  if (wait === 'nibbling' || wait === 'window') return false
  return thiefOnStage(runs, t, calm)
}

/** Con cá kẻ trộm đang tha (đúng loài, màu như cá vớt lên ở fish.ts), null nếu không lấy được gì. */
export function carryLook(r: Pick<ThiefRun, 'state' | 'fish'>): { speciesId: string; tint: FishTint; lengthM: number } | null {
  if (r.state !== 'stealing' || !r.fish) return null
  const look = fishLook(r.fish.speciesId, r.fish.weightG)
  return { speciesId: r.fish.speciesId, tint: look.tint, lengthM: look.lengthM }
}

// ---------------------------------------------------------------- vịt

export interface DuckSpot {
  cx: number
  cz: number
  r: number
  /** rad/giây, âm = bơi ngược chiều kim đồng hồ */
  speed: number
  phase: number
  /** chu kỳ lặn (giây) và lệch pha */
  diveEvery: number
  diveAt: number
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/**
 * Chỗ bơi của n con vịt ở chỗ ngồi này (hệ nhìn): vòng bơi nằm trọn trên nước, cách mép bờ, không cắt hành lang dây và
 * phao (CORRIDOR). Tất định theo (hồ, chỗ ngồi).
 */
export function duckSpots(theme: Theme, seat: SeatKind, n: number): DuckSpot[] {
  if (n <= 0) return []
  const cands: [number, number][] = []
  for (const z of [-7, -10, -13, -16, -19]) for (const x of [-10, -7.5, -5, -3, 3.5, 5.5, 8, 10.5]) cands.push([x, z])
  const ok = cands.filter(([x, z]) => {
    const r = 1.6
    if (Math.abs(x - CORRIDOR.x) < CORRIDOR.half + r + 0.6) return false
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      if (groundAt(theme, x + Math.cos(a) * r, z + Math.sin(a) * r, seat).kind !== 'water') return false
    }
    return groundAt(theme, x, z, seat).kind === 'water'
  })
  let h = hash(`${theme}/${seat}`)
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0
    return (h >>> 0) / 4294967296
  }
  // trộn tất định rồi lấy n chỗ đầu (chỗ ít thì vịt bơi chung một vòng, lệch pha)
  const pool = [...ok]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
  }
  if (pool.length === 0) return []
  return Array.from({ length: n }, (_, i) => {
    const [cx, cz] = pool[i % pool.length]!
    return { cx, cz, r: 0.6 + next() * 0.8, speed: (0.04 + next() * 0.06) * (next() < 0.5 ? -1 : 1), phase: next() * Math.PI * 2 + i, diveEvery: 22 + next() * 26, diveAt: next() * 20 }
  })
}

/** Lặn bao lâu (giây) mỗi lần. */
export const DUCK_DIVE_S = 2.4

/** Vịt ở giây el: vị trí trên mặt nước, hướng bơi, độ chúi khi lặn (0 = nổi, 1 = lặn hẳn). calm: không lặn, bơi chậm hơn. */
export function duckAt(d: DuckSpot, el: number, calm = false): { x: number; y: number; z: number; ry: number; dive: number } {
  const a = d.phase + el * d.speed * (calm ? 0.5 : 1)
  const x = d.cx + Math.cos(a) * d.r
  const z = d.cz + Math.sin(a) * d.r
  // tiếp tuyến vòng bơi: đầu hướng theo chiều bơi
  const ry = Math.atan2(-Math.sin(a) * Math.sign(d.speed), Math.cos(a) * Math.sign(d.speed))
  let dive = 0
  if (!calm) {
    const k = (el + d.diveAt) % d.diveEvery
    if (k < DUCK_DIVE_S) dive = Math.sin((Math.PI * k) / DUCK_DIVE_S)
  }
  return { x, y: WATER_Y + 0.03 - dive * 0.12, z, ry, dive }
}
