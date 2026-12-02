/**
 * Đổi chỗ ngồi trong cảnh 3D: người chơi đứng dậy, ôm đồ đi theo lối quanh hồ sang chỗ mới rồi ngồi xuống, camera bay
 * lên nhìn từ trên trời (thấy cả chỗ cũ lẫn chỗ mới) rồi hạ về góc ngồi câu. Chỉ là hình: luật chơi đổi ngay lúc bấm
 * (store.changeSeat), không đụng tới sim.
 *
 * Hàm thuần (không three, không DOM), tất định, mọi toạ độ trong hệ hồ (terrain.ts) để dù cảnh đang dựng theo chỗ cũ
 * hay chỗ mới (Scene3D xoay cả hồ theo chỗ đang hiện) thì người, thuyền, camera vẫn đúng chỗ:
 * - `seatRoute`: lối đi từ chỗ cũ sang chỗ mới, dùng lối của hàng xóm (walkways.ts). Bến sông sang bờ bên kia: hàng xóm
 *   đi ra tận đầu khúc sông (x ±78 m) qua đò, người chơi thì đi đò thẳng từ bậc câu này sang bậc câu kia nếu cả quãng là
 *   nước (không thì đi như hàng xóm, chặng đò hiện ngay ở bờ kia).
 * - `walkTimeline`, `stageAt`, `walkDistance`: thời gian theo độ dài lối, có trần (đi lâu thì chán).
 * - `walkerAt`: chỗ đứng, hướng mặt, độ cao, đang ôm đồ hay không, cỡ phóng to, góc vung chân tay kiểu Minecraft.
 * - `topView`, `camAt`: camera nhìn từ trên xuống ôm cả lối đi, và đường bay giữa các góc.
 */
import { PLAYER_SPOT, PLAYER_YAW } from './people'
import { lakeGroundAt, lakeShoreDistance, lakeSurfaceAt, NEAR_EDGE_Z, type P2, type Pose, type SeatKind, seatPose, type Theme, toLake, WATER_Y } from './terrain'
import { npcSeatSpot, walkPath } from './walkways'

/** Các số chọn theo cảm giác (TODO.md có mục 🙋 để chủ dự án duyệt). */
export const SEAT_WALK = {
  /** đứng dậy, ôm đồ, quay người (s) */
  riseS: 0.9,
  /** ngồi xuống (clip SitDown 0,96 s), đặt đồ (s) */
  settleS: 1.2,
  /**
   * đi bộ: tốc độ (m/s), nhanh hơn đi thật (1,3 m/s) vì lối ở hồ dài 18–86 m; chặng đi có sàn và trần để cả lần đổi
   * chỗ mất 8–15 s (chủ dự án chốt 2026-12-02). Lối dài nhất (86 m) thì đi ~6,7 m/s cho khỏi quá 15 s.
   */
  mps: 5,
  minWalkS: 5.9,
  maxWalkS: 12.9,
  /** camera bay lên, hạ xuống tối đa bao lâu (s), chồng lên quãng đầu và cuối của chặng đi */
  camUpS: 2.2,
  camDownS: 2.4,
  /** vung chân tay kiểu Minecraft: biên độ chân và tay (rad), lên/xuống biên độ trong (s); nhịp theo quãng đã đi */
  legAmp: 1,
  /** dài chân người chơi (hông → gót, m; model đầu to chân ngắn) ở cỡ thật: một chu kỳ vung đi được 4 × dài chân × sin(biên độ), chân không trượt */
  legM: 0.36,
  armAmp: 0.8,
  swingRampS: 0.25,
  /**
   * lúc đi người phóng to chừng này lần cho dễ thấy từ trên cao (hàng xóm ở xa cũng phóng to, npcScaleAt). Chỉ 1,6:
   * camera phải ôm trọn hai chỗ ngồi (cách nhau 18–52 m) nên không hạ thấp hơn được; không phóng thì người chỉ còn
   * cái nón ~25 px trên máy tính
   */
  boost: 1.6,
  /** phóng to thêm khi camera phải lên cao (điện thoại dọc, lối dài) để nón vẫn rộng ≥ hatMinPx điểm ảnh CSS; tối đa maxBoost */
  hatMinPx: 30,
  maxBoost: 3,
  /** góc cúi của camera trên trời (rad so với phương ngang): π/2, nhìn thẳng từ trên xuống (chủ dự án chốt 2026-12-02) */
  topPitch: Math.PI / 2,
  /** góc lượn qua đầu người chơi ở chỗ cũ (lúc bay lên) và ở chỗ mới (lúc hạ xuống): cách người (m), góc cúi (rad) */
  overDist: 7,
  overPitch: 0.8,
  /** camera trên cao: thấp nhất, cao nhất (m) */
  minHeight: 14,
  maxHeight: 95,
} as const

// ---------------------------------------------------------------- lối đi

/** Một điểm trên lối (hệ hồ). boat: chặng tới điểm này đi bằng đò; jump: tới điểm này thì hiện ngay (đò ở đầu khúc sông). */
export type RoutePt = { x: number; z: number; boat?: boolean; jump?: boolean }
export type Route = { pts: RoutePt[]; cum: number[]; len: number; from: SeatKind; to: SeatKind; theme: Theme }

function mkRoute(theme: Theme, from: SeatKind, to: SeatKind, raw: RoutePt[]): Route {
  const pts: RoutePt[] = []
  for (const p of raw) {
    const last = pts.at(-1)
    if (last && !p.jump && Math.hypot(p.x - last.x, p.z - last.z) < 0.05) continue
    pts.push(p)
  }
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + (pts[i]!.jump ? 0 : Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z)))
  return { pts, cum, len: cum.at(-1)!, from, to, theme }
}

/** Chỗ người chơi ngồi ở chỗ `kind` (gót chân, hệ hồ). */
export const playerSeatAt = (theme: Theme, kind: SeatKind): P2 => toLake(seatPose(theme, kind), PLAYER_SPOT[0], PLAYER_SPOT[1])
/** Hướng mặt người chơi khi ngồi ở chỗ `kind` (hệ hồ, radian quanh trục đứng, 0 = +z). */
export const playerSeatYaw = (theme: Theme, kind: SeatKind) => seatPose(theme, kind).ry + Math.PI + PLAYER_YAW

/** Thân đò dài (m), để chừa khỏi mép bờ */
export const BOAT = { len: 1.7, w: 0.75, deckY: WATER_Y + 0.14 } as const
/** Đò đậu cách mép bậc câu chừng này (m, ra phía nước), đuôi đò còn cách bờ ~0,3 m */
const BOAT_OUT = 1.15

/** Cả quãng a→b là nước, cách bờ ≥ `clear` m (bỏ qua đoạn sát hai đầu dài `skip` m). */
function wet(theme: Theme, a: P2, b: P2, clear: number, skipA: number, skipB: number): boolean {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  for (let d = skipA; d <= len - skipB; d += 0.4) {
    const x = a[0] + ((b[0] - a[0]) * d) / len
    const z = a[1] + ((b[1] - a[1]) * d) / len
    if (lakeGroundAt(theme, x, z).kind !== 'water' || lakeShoreDistance(theme, x, z, 2) < clear) return false
  }
  return true
}

/** Đi đò thẳng giữa hai bậc câu (bến sông), qua vài điểm ra giữa dòng nếu đi thẳng vướng doi đất; không được thì null. */
function boatRoute(theme: Theme, a: Pose, b: Pose): RoutePt[] | null {
  const out = (p: Pose, d: number) => toLake(p, PLAYER_SPOT[0], NEAR_EDGE_Z - d)
  for (const d of [0, 3, 6, 9]) {
    const way = d === 0 ? [out(a, BOAT_OUT), out(b, BOAT_OUT)] : [out(a, BOAT_OUT), out(a, BOAT_OUT + d), out(b, BOAT_OUT + d), out(b, BOAT_OUT)]
    let ok = true
    for (let i = 1; i < way.length && ok; i++) ok = wet(theme, way[i - 1]!, way[i]!, 0.45, i === 1 ? 1 : 0, i === way.length - 1 ? 1 : 0)
    if (!ok) continue
    const edge = (p: Pose) => toLake(p, PLAYER_SPOT[0], NEAR_EDGE_Z + 0.15)
    const ea = edge(a)
    const eb = edge(b)
    return [{ x: ea[0], z: ea[1] }, ...way.map((p, i) => ({ x: p[0], z: p[1], boat: i > 0 })), { x: eb[0], z: eb[1] }]
  }
  return null
}

/**
 * Lối từ chỗ ngồi `from` sang `to` (hệ hồ): đứng dậy ở ghế, lùi ra lối đi sau lưng các bậc câu theo đúng chặng của
 * hàng xóm, đi dọc lối, rẽ vào chỗ mới, tới ghế. Sang bờ bên kia sông thì đi đò (xem boatRoute).
 */
export function seatRoute(theme: Theme, from: SeatKind, to: SeatKind): Route {
  const a = seatPose(theme, from)
  const b = seatPose(theme, to)
  const s = playerSeatAt(theme, from)
  const e = playerSeatAt(theme, to)
  const start: RoutePt = { x: s[0], z: s[1] }
  const end: RoutePt = { x: e[0], z: e[1] }
  if (from === to) return mkRoute(theme, from, to, [start, end])
  const heel = npcSeatSpot(theme, from).at
  const path = walkPath(theme, heel, npcSeatSpot(theme, to).at)
  if (path.some((p) => p.length === 3)) {
    const boat = boatRoute(theme, a, b)
    if (boat) return mkRoute(theme, from, to, [start, ...boat, end])
  }
  return mkRoute(theme, from, to, [start, { x: heel[0], z: heel[1] }, ...path.map((p) => ({ x: p[0], z: p[1], ...(p.length === 3 ? { jump: true } : {}) })), end])
}

/** Quãng (m) nơi chặng đò bắt đầu và kết thúc, hoặc null nếu không đi đò. */
export function boatSpan(r: Route): [number, number] | null {
  const i = r.pts.findIndex((p) => p.boat)
  if (i < 0) return null
  let j = i
  while (r.pts[j + 1]?.boat) j++
  return [r.cum[i - 1]!, r.cum[j]!]
}

/** Điểm ở quãng s (m) trên lối. */
export function pointAt(r: Route, s: number): { x: number; z: number; seg: number } {
  const { pts, cum } = r
  if (pts.length === 1 || s <= 0) return { x: pts[0]!.x, z: pts[0]!.z, seg: 1 }
  if (s >= r.len) return { x: pts.at(-1)!.x, z: pts.at(-1)!.z, seg: pts.length - 1 }
  let i = 1
  while (i < pts.length - 1 && cum[i]! < s) i++
  // chặng đò hiện ngay (độ dài 0): đã qua điểm đó thì ở bờ bên kia
  while (i < pts.length - 1 && cum[i]! <= s && pts[i + 1]!.jump) i++
  const a = pts[i - 1]!
  const b = pts[i]!
  const span = cum[i]! - cum[i - 1]!
  const u = span > 1e-9 ? (s - cum[i - 1]!) / span : 1
  return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, seg: i }
}

/** Hướng đi ở quãng s (hệ hồ, radian quanh trục đứng, 0 = +z): nhìn trước, sau một chút cho khúc rẽ mượt. */
export function headingAt(r: Route, s: number, look = 0.7): number {
  const a = pointAt(r, Math.max(0, Math.min(r.len - 0.05, s - look)))
  const b = pointAt(r, Math.min(r.len, Math.max(0.05, s + look)))
  if (Math.hypot(b.x - a.x, b.z - a.z) < 1e-6) return 0
  return Math.atan2(b.x - a.x, b.z - a.z)
}

/** Đang ở trên đò không. */
export function onBoat(r: Route, s: number): boolean {
  const span = boatSpan(r)
  return !!span && s > span[0] + 1e-6 && s < span[1] - 1e-6
}

/**
 * Độ cao bàn chân ở quãng s: theo mặt đất (bậc câu 0,2 m, bờ 0,6 m), lấy trung bình vài điểm quanh đó để bước lên
 * xuống bậc mượt; trên đò thì đứng trên sàn đò, lúc bước xuống đò thì hạ dần.
 */
export function groundAtRoute(r: Route, s: number): number {
  const span = boatSpan(r)
  if (span && s >= span[0] && s <= span[1]) return BOAT.deckY
  let y = 0
  const taps = [-0.35, 0, 0.35]
  for (const d of taps) {
    const p = pointAt(r, Math.max(0, Math.min(r.len, s + d)))
    const g = lakeGroundAt(r.theme, p.x, p.z)
    y += g.kind === 'land' ? g.y : span ? BOAT.deckY : lakeSurfaceAt(r.theme, p.x, p.z)
  }
  return y / taps.length
}

// ---------------------------------------------------------------- thời gian

export type Timeline = { rise: number; walk: number; settle: number; total: number }

/** Nón lá người chơi nhìn từ trên xuống: đường kính (m) ở cỡ thật (rig.ts HAT.radius 1 đơn vị × PLAYER_SCALE 0,45) */
export const HAT_D = 0.9

/**
 * Cỡ phóng to người chơi lúc đi, theo độ cao camera trên trời: ít nhất SEAT_WALK.boost; camera lên cao (điện thoại dọc,
 * lối dài) thì to thêm để nón lá vẫn rộng ≥ hatMinPx điểm ảnh, dễ dõi theo; không quá maxBoost.
 */
export function walkerScale(heightM: number, vfovDeg: number, heightPx: number): number {
  const pxPerM = heightPx / (2 * heightM * Math.tan((vfovDeg * Math.PI) / 360))
  const want = SEAT_WALK.hatMinPx / (HAT_D * pxPerM)
  return Math.min(SEAT_WALK.maxBoost, Math.max(SEAT_WALK.boost, want))
}

/** Thời lượng theo độ dài lối: đi SEAT_WALK.mps, có sàn và trần. Tổng 8–15 s. */
export function walkTimeline(lenM: number): Timeline {
  const walk = Math.min(SEAT_WALK.maxWalkS, Math.max(SEAT_WALK.minWalkS, lenM / SEAT_WALK.mps))
  return { rise: SEAT_WALK.riseS, walk, settle: SEAT_WALK.settleS, total: SEAT_WALK.riseS + walk + SEAT_WALK.settleS }
}

export type Stage = 'rise' | 'walk' | 'settle' | 'done'
/** Đang ở chặng nào lúc t (s từ lúc bắt đầu), u là tỉ lệ đã qua của chặng đó (0..1). */
export function stageAt(tl: Timeline, t: number): { stage: Stage; u: number } {
  if (t < tl.rise) return { stage: 'rise', u: Math.max(0, t) / tl.rise }
  if (t < tl.rise + tl.walk) return { stage: 'walk', u: (t - tl.rise) / tl.walk }
  if (t < tl.total) return { stage: 'settle', u: (t - tl.rise - tl.walk) / tl.settle }
  return { stage: 'done', u: 1 }
}

/**
 * Tỉ lệ quãng đã đi theo tỉ lệ thời gian u của chặng đi (0..1): tăng tốc đều trong `ramp` đầu, đi đều, chậm dần trong
 * `ramp` cuối (không giật lúc khởi hành và lúc tới). Đơn điệu, 0 → 0, 1 → 1.
 */
export function walkDistance(u: number, ramp = 0.12): number {
  const t = Math.min(1, Math.max(0, u))
  const v = 1 / (1 - ramp) // tốc độ lúc đi đều
  if (t < ramp) return (v * t * t) / (2 * ramp)
  if (t > 1 - ramp) return 1 - (v * (1 - t) * (1 - t)) / (2 * ramp)
  return v * (t - ramp / 2)
}

const smooth = (u: number) => {
  const t = Math.min(1, Math.max(0, u))
  return t * t * (3 - 2 * t)
}

/** Một chu kỳ vung chân (hai bước) đi được bao nhiêu mét, với người ở cỡ `scale`: bàn chân không trượt trên đất. */
export const strideLength = (scale: number) => 4 * SEAT_WALK.legM * scale * Math.sin(SEAT_WALK.legAmp)

/**
 * Góc vung chân kiểu Minecraft (rad, quanh hông; chân kia và tay ngược dấu): theo quãng đã đi `s` (m), mỗi
 * strideLength(scale) mét một chu kỳ, nên đi nhanh thì bước nhanh, đi chậm (lúc khởi hành, lúc tới) thì bước chậm.
 * Biên độ tăng dần lúc khởi hành và về 0 lúc tới nơi (hai chân khép lại khi dừng). Tay vung theo armAmp/legAmp.
 */
export function strideAngle(s: number, tWalk: number, walkS: number, scale: number = SEAT_WALK.boost): number {
  if (tWalk <= 0 || tWalk >= walkS) return 0
  const env = Math.min(1, tWalk / SEAT_WALK.swingRampS, (walkS - tWalk) / SEAT_WALK.swingRampS)
  return SEAT_WALK.legAmp * env * Math.sin((2 * Math.PI * s) / strideLength(scale))
}

/** Chân thẳng đơ dài legLen vung góc a thì bàn chân nhấc lên chừng này: hạ người xuống bấy nhiêu để chân luôn chạm đất. */
export const strideDrop = (a: number, legLen: number) => legLen * (1 - Math.cos(a))

/** Góc nhỏ nhất từ a tới b (radian, -π..π). */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (2 * Math.PI)
  if (d > Math.PI) d -= 2 * Math.PI
  if (d < -Math.PI) d += 2 * Math.PI
  return d
}
const lerpAngle = (a: number, b: number, u: number) => a + angleDelta(a, b) * u

// ---------------------------------------------------------------- người đi

export type Walker = {
  x: number
  z: number
  /** độ cao gót chân (chưa trừ strideDrop) */
  y: number
  /** hướng mặt (hệ hồ) */
  yaw: number
  stage: Stage
  /** đã đứng dậy (đi, đứng); false: ngồi (cả lúc đang ngồi xuống) */
  standing: boolean
  /** đang ôm đồ (đồ ở ghế cũ, ghế mới ẩn đi); false: đồ bày ở ghế */
  carrying: boolean
  /** góc vung chân (rad) */
  swing: number
  /** cỡ phóng to so với lúc ngồi */
  boost: number
  /** trên đò: không vung chân */
  boat: boolean
  /** đã đi bao nhiêu mét */
  s: number
}

/**
 * Người chơi lúc t (s từ lúc bắt đầu). Đứng dậy: ôm đồ ngay, quay người dần từ hướng ngồi sang hướng đi. Đi: theo
 * lối, nhanh dần rồi chậm dần, vung chân tay. Tới nơi: ngồi xuống quay ra hồ, đồ bày ra ghế mới.
 * Phóng to lên B (walkerScale) trong lúc đứng dậy (camera đang bay lên), thu về cỡ thật trước khi ngồi.
 */
export function walkerAt(r: Route, tl: Timeline, t: number, B: number = SEAT_WALK.boost): Walker {
  const { stage, u } = stageAt(tl, t)
  const seatYawFrom = playerSeatYaw(r.theme, r.from)
  const seatYawTo = playerSeatYaw(r.theme, r.to)
  // phóng to theo camera: camera còn gần thì cỡ thật, lên cao thì to dần
  const lift = camLift(tl, t)
  const high = lift.phase === 'top' ? 1 : lift.phase === 'up' ? lift.u : lift.phase === 'down' ? 1 - lift.u : 0
  if (stage === 'rise') {
    const p = r.pts[0]!
    const turn = smooth((u - 0.35) / 0.65)
    return { x: p.x, z: p.z, y: groundAtRoute(r, 0), yaw: lerpAngle(seatYawFrom, headingAt(r, 0), turn), stage, standing: true, carrying: true, swing: 0, boost: 1 + (B - 1) * high, boat: false, s: 0 }
  }
  if (stage === 'walk') {
    const s = r.len * walkDistance(u)
    const p = pointAt(r, s)
    const tWalk = u * tl.walk
    // thu về cỡ thật trong 0,6 s cuối, quay dần ra hồ trong 0,35 s cuối
    const left = tl.walk - tWalk
    const boost = 1 + (B - 1) * Math.min(high, smooth(left / 0.6))
    const yaw = lerpAngle(headingAt(r, s), seatYawTo, smooth(1 - left / 0.35))
    const boat = onBoat(r, s)
    return { x: p.x, z: p.z, y: groundAtRoute(r, s), yaw, stage, standing: true, carrying: true, swing: boat ? 0 : strideAngle(s, tWalk, tl.walk, B), boost, boat, s }
  }
  const p = r.pts.at(-1)!
  return { x: p.x, z: p.z, y: groundAtRoute(r, r.len), yaw: seatYawTo, stage, standing: false, carrying: false, swing: 0, boost: 1, boat: false, s: r.len }
}

// ---------------------------------------------------------------- camera

/**
 * Một góc camera tính theo điểm nhìn: target (x, y, z), khoảng cách tới target, góc cúi (rad, dương là nhìn xuống),
 * yaw (hướng nhìn theo phương ngang, radian quanh trục đứng, 0 = +z). Hệ hồ.
 */
export type CamParams = { target: readonly [number, number, number]; dist: number; pitch: number; yaw: number }

export function camFrom(pos: readonly [number, number, number], look: readonly [number, number, number]): CamParams {
  const dx = look[0] - pos[0]
  const dy = look[1] - pos[1]
  const dz = look[2] - pos[2]
  const dist = Math.hypot(dx, dy, dz) || 1e-6
  return { target: look, dist, pitch: Math.asin(Math.max(-1, Math.min(1, -dy / dist))), yaw: Math.atan2(dx, dz) }
}

export function camPos(c: CamParams): [number, number, number] {
  const h = Math.cos(c.pitch)
  return [c.target[0] - c.dist * h * Math.sin(c.yaw), c.target[1] + c.dist * Math.sin(c.pitch), c.target[2] - c.dist * h * Math.cos(c.yaw)]
}

/**
 * Hướng "lên" của khung hình (hệ hồ): vuông góc với hướng nhìn, nghiêng về phía yaw. Nhìn thẳng xuống (pitch π/2) thì
 * lookAt với trục y làm hướng lên không xác định được màn hình quay về đâu, nên camera dùng hướng này.
 */
export function camUp(c: CamParams): [number, number, number] {
  const s = Math.sin(c.pitch)
  return [s * Math.sin(c.yaw), Math.cos(c.pitch), s * Math.cos(c.yaw)]
}

/** Trộn hai góc camera: điểm nhìn đi thẳng, khoảng cách theo tỉ lệ (bay lên đều mắt), góc cúi và yaw theo đường ngắn. */
export function mixCam(a: CamParams, b: CamParams, u: number): CamParams {
  const k = Math.min(1, Math.max(0, u))
  return {
    target: [a.target[0] + (b.target[0] - a.target[0]) * k, a.target[1] + (b.target[1] - a.target[1]) * k, a.target[2] + (b.target[2] - a.target[2]) * k],
    dist: a.dist * Math.pow(b.dist / a.dist, k),
    pitch: a.pitch + (b.pitch - a.pitch) * k,
    yaw: lerpAngle(a.yaw, b.yaw, k),
  }
}

/** Lề quanh lối đi: dọc, ngang (×), cộng thêm PAD m. */
const MARGIN = { v: 1.08, h: 1.1, pad: 2.5 } as const

/** Phần khung hình bị thanh trên (`top`) và thanh hành động (`bottom`) che, tính theo chiều cao màn hình (0..1). */
export type HudBands = { top: number; bottom: number }
const NO_HUD: HudBands = { top: 0.1, bottom: 0.2 }

/** Độ cao cần để thấy trọn các điểm (hệ hồ) khi nhìn từ trên xuống với hướng `yaw`, trong phần khung hình không bị che. */
function heightFor(pts: readonly P2[], yaw: number, aspect: number, vfovDeg: number, hud: HudBands): { h: number; cu: number; cv: number } {
  const fx = Math.sin(yaw)
  const fz = Math.cos(yaw)
  let u0 = Infinity
  let u1 = -Infinity
  let v0 = Infinity
  let v1 = -Infinity
  for (const [x, z] of pts) {
    const u = x * fz - z * fx // ngang màn hình
    const v = x * fx + z * fz // dọc màn hình (về phía trên)
    u0 = Math.min(u0, u)
    u1 = Math.max(u1, u)
    v0 = Math.min(v0, v)
    v1 = Math.max(v1, v)
  }
  const tan = Math.tan((vfovDeg * Math.PI) / 360)
  const free = Math.max(0.3, 1 - hud.top - hud.bottom)
  const h = Math.max((((u1 - u0) / 2 + MARGIN.pad) * MARGIN.h) / (tan * aspect), (((v1 - v0) / 2 + MARGIN.pad) * MARGIN.v) / (tan * free))
  return { h, cu: (u0 + u1) / 2, cv: (v0 + v1) / 2 }
}

/**
 * Góc nhìn từ trên trời ôm trọn lối đi (cả chỗ cũ và chỗ mới). Hướng màn hình: trục chỗ cũ → chỗ mới nằm dọc theo
 * cạnh dài của khung hình (ngang trên máy tính, dọc trên điện thoại dọc); trong hai chiều, chọn chiều quay ít so với
 * hướng camera lúc bắt đầu (`fromYaw`). Thử cả chiều vuông góc, lấy chiều nào thấp hơn hẳn.
 */
export function topView(r: Route, aspect: number, vfovDeg: number, fromYaw: number, hud: HudBands = NO_HUD): CamParams {
  const pts: P2[] = r.pts.map((p) => [p.x, p.z])
  const s = r.pts[0]!
  const e = r.pts.at(-1)!
  const axis = Math.hypot(e.x - s.x, e.z - s.z) > 0.5 ? Math.atan2(e.x - s.x, e.z - s.z) : fromYaw
  // màn ngang: trục nằm ngang (nhìn vuông góc với trục); màn dọc: trục nằm dọc
  const along = aspect < 1
  const cands = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((k) => axis + k)
  let best: { yaw: number; h: number; cu: number; cv: number; score: number } | null = null
  for (const yaw of cands) {
    const f = heightFor(pts, yaw, aspect, vfovDeg, hud)
    const preferred = Math.abs(Math.abs(angleDelta(axis, yaw)) - (along ? 0 : Math.PI / 2)) < 0.01
    const score = f.h * (preferred ? 1 : 1.25) * (1 + (0.15 * Math.abs(angleDelta(fromYaw, yaw))) / Math.PI)
    if (!best || score < best.score) best = { yaw, ...f, score }
  }
  const b = best!
  const h = Math.min(SEAT_WALK.maxHeight, Math.max(SEAT_WALK.minHeight, b.h))
  const fx = Math.sin(b.yaw)
  const fz = Math.cos(b.yaw)
  // lối đi nằm giữa phần không bị che: thanh dưới che nhiều hơn thanh trên thì đẩy điểm nhìn về phía dưới màn hình
  const halfV = h * Math.tan((vfovDeg * Math.PI) / 360)
  const cv = b.cv - (hud.bottom - hud.top) * halfV
  // tâm khung hình về lại hệ hồ (u, v là toạ độ ngang, dọc màn hình)
  const cx = b.cu * fz + cv * fx
  const cz = -b.cu * fx + cv * fz
  const pitch = SEAT_WALK.topPitch
  return { target: [cx, 0.4, cz], dist: h / Math.sin(pitch), pitch, yaw: b.yaw }
}

/** Tỉ lệ bay lên (0..1) của camera lúc t: lên trong camUpS đầu, hạ trong camDownS cuối, ở giữa đứng yên trên cao. */
export function camLift(tl: Timeline, t: number): { phase: 'up' | 'top' | 'down' | 'done'; u: number } {
  const up = Math.min(SEAT_WALK.camUpS, tl.rise + tl.walk * 0.45)
  const down = Math.min(SEAT_WALK.camDownS, tl.settle + tl.walk * 0.4)
  if (t < up) return { phase: 'up', u: smoother(t / up) }
  if (t < tl.total - down) return { phase: 'top', u: 1 }
  if (t < tl.total) return { phase: 'down', u: smoother((t - (tl.total - down)) / down) }
  return { phase: 'done', u: 1 }
}

function smoother(u: number) {
  const t = Math.min(1, Math.max(0, u))
  return t * t * t * (t * (t * 6 - 15) + 10)
}

/** Góc lượn qua đầu người chơi ngồi ở chỗ `kind`, nhìn theo hướng `yaw` (lúc bay lên thấy người đứng dậy ôm đồ, lúc hạ xuống thấy người ngồi xuống). */
export function overSeat(theme: Theme, kind: SeatKind, yaw: number): CamParams {
  const [x, z] = playerSeatAt(theme, kind)
  return { target: [x, 0.9, z], dist: SEAT_WALK.overDist, pitch: SEAT_WALK.overPitch, yaw }
}

/**
 * Camera lúc t: từ góc lúc bắt đầu (`start`, thường là góc ngồi câu ở chỗ cũ) lượn qua đầu người chơi ở chỗ cũ
 * (`over0`) rồi bay lên góc trên trời (`top`); hạ xuống qua đầu người chơi ở chỗ mới (`over1`) về góc mặc định ở chỗ
 * mới (`end`, đọc lại mỗi khung hình vì góc mặc định có thể đổi, vd. bật góc rộng). Mỗi lượt lên, xuống trơn một
 * mạch (không dừng ở góc giữa).
 */
export function camAt(tl: Timeline, t: number, start: CamParams, top: CamParams, end: CamParams, over0?: CamParams, over1?: CamParams): CamParams {
  const l = camLift(tl, t)
  const via = (a: CamParams, mid: CamParams | undefined, b: CamParams, u: number) => (!mid ? mixCam(a, b, u) : u < 0.5 ? mixCam(a, mid, u * 2) : mixCam(mid, b, u * 2 - 1))
  if (l.phase === 'up') return via(start, over0, top, l.u)
  if (l.phase === 'top') return top
  if (l.phase === 'down') return via(top, over1, end, l.u)
  return end
}
