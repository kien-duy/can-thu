/**
 * Hình hồ thật của từng địa điểm: một nguồn duy nhất cho cảnh 3D, sơ đồ hồ (LakeMap.tsx) và bài kiểm tra cảnh.
 *
 * Hai hệ toạ độ (mét, mặt phẳng x–z, y lên trời):
 * - **hệ hồ**: cố định cho cả địa điểm, nhìn từ trên xuống x sang đông (phải), z về nam (xuống dưới sơ đồ). Mép nước,
 *   chỗ ngồi, lối đi, quán nước, cây cối, phông xa (backdrop.ts) đều đặt trong hệ này. Hệ hồ trùng với hệ nhìn của chỗ
 *   ngồi mặc định (bờ đập giữa, cầu tre, mỏm đá): mép nước chỗ đó ở (0, 1), mặt nhìn về bắc (z âm).
 * - **hệ nhìn** của một chỗ ngồi: người câu ở gần (0, 1,5), mép nước ở z = 1 (NEAR_EDGE_Z), mặt hồ trải về z âm. Cần,
 *   dây, phao, cá, camera vẫn dựng trong hệ này như trước; Scene3D.tsx xoay và dời cả hồ (một group) sao cho chỗ đang
 *   ngồi rơi đúng vào đó, nên đổi chỗ là thật sự sang khúc bờ khác, nhìn thấy các chỗ khác ở đúng chỗ của chúng.
 *   `seatPose` cho phép đổi hệ nhìn → hệ hồ (`toLake`) và ngược lại (`toView`).
 *
 * Mép nước: đường cong trơn (Catmull-Rom hướng tâm) qua các điểm điều khiển, rồi mỗi chỗ ngồi khoét một bậc câu
 * thấp (NEAR_BANK_Y) vào bờ: mép bậc thẳng trước mặt người câu, có doi đất với gốc cây (chỗ bóng mát) hay cống nước
 * (chỗ nước vào). Đất là các đa giác: bờ quanh hồ (FAR_BANK_Y, cắt đôi cho đa giác đơn) và các bậc câu; chỗ nào không
 * có đất là nước. groundAt() trả lời "dưới điểm này là gì" cho bài kiểm tra cảnh (audit.ts), lớp gỡ lỗi ?debug=scene,
 * bảng khoảng cách tới bờ của mặt nước (water.ts) và bố cục cây cỏ (layout.ts).
 *
 * Hàm thuần (không đụng three, không đụng DOM), tất định.
 */
import type { LocTheme } from '../../content'

export type Theme = LocTheme
/** Cảnh giữa núi đồi (hồ núi, moong đá): vách đá bờ bắc, núi cao, ít bụi cây. */
export const highland = (theme: Theme) => theme === 'mountain' || theme === 'quarry'
export type SeatKind = 'open' | 'inlet' | 'shade' | 'deep' | 'reeds'
export const SEAT_KIND_LIST: readonly SeatKind[] = ['open', 'inlet', 'shade', 'deep', 'reeds']

/** Kiểu mặt đất, quyết định màu khối đất (Scene3D.tsx). */
export type Surface = 'grass' | 'paved' | 'rock'

export type P2 = readonly [number, number]
type Base = { id: string; top: number; surface: Surface }
/** x0 < x1, z0 < z1 */
export type RectLand = Base & { kind: 'rect'; x0: number; x1: number; z0: number; z1: number }
/** Đa giác đơn (lồi hay lõm), đỉnh [x, z] theo thứ tự quanh viền. */
export type PolyLand = Base & { kind: 'poly'; pts: readonly P2[] }
export type Land = RectLand | PolyLand

export type Ground = { kind: 'land'; y: number; id: string } | { kind: 'water' }

export const WATER_Y = 0
/** Mặt bậc câu (chỗ người câu, hàng xóm ngồi) và mặt bờ quanh hồ (lối đi, cây, ô dù, quán). */
export const NEAR_BANK_Y = 0.2
export const FAR_BANK_Y = 0.6
/** Đáy các khối đất (chìm dưới mặt nước, không thấy). */
export const LAND_BOTTOM = -1.2
/** Mép nước trước mặt người câu, trong hệ nhìn của chỗ ngồi. */
export const NEAR_EDGE_Z = 1

/** Khung khu chơi (hệ hồ): các mảnh đất phủ kín khung này trừ mặt nước (phông xa, backdrop.ts, ở ngoài khung). */
export const PLAY_BOX = { x0: -80, x1: 80, z0: -48, z1: 9 } as const

/** Bậc câu: lùi vào bờ tới z = NEAR_EDGE_Z + PAD_DEPTH (hệ nhìn), hai đầu vuốt về mép hồ trong PAD_TAPER m. */
export const PAD_DEPTH = 2.2
const PAD_TAPER = 1.2
/** Lối đi quanh hồ cách mép nước trơn chừng này (m), sau lưng các bậc câu. */
export const LANE_OFFSET = 4.1
/** Hàng xóm ngồi ở đây (hệ nhìn của chỗ ngồi, gót chân): lùi vào bậc câu hơn người chơi một chút (người to hơn). */
export const NPC_HEEL: P2 = [0, 1.6]

// ---------------------------------------------------------------- đổi hệ toạ độ

/** Đặt hệ con vào hệ cha: gốc hệ con ở (x, z), xoay ry quanh trục đứng (như group của three: rotation.y = ry). */
export type Pose = { readonly x: number; readonly z: number; readonly ry: number }
export const IDENTITY: Pose = { x: 0, z: 0, ry: 0 }
/** Điểm (lx, lz) của hệ con ra hệ cha. */
export function toLake(p: Pose, lx: number, lz: number): [number, number] {
  const c = Math.cos(p.ry)
  const s = Math.sin(p.ry)
  return [p.x + lx * c + lz * s, p.z - lx * s + lz * c]
}
/** Điểm (x, z) của hệ cha ra hệ con. */
export function toView(p: Pose, x: number, z: number): [number, number] {
  const c = Math.cos(p.ry)
  const s = Math.sin(p.ry)
  const dx = x - p.x
  const dz = z - p.z
  return [dx * c - dz * s, dx * s + dz * c]
}
/** Hướng (radian, 0 = +z) trong hệ con ra hệ cha. */
export const headingToLake = (p: Pose, ry: number) => ry + p.ry

// ---------------------------------------------------------------- mô tả hồ

type SeatSpec = {
  /** gần chỗ này trên mép nước trơn (hệ hồ); hoặc `edge` + `face`: đặt đúng mép và hướng nhìn */
  near?: P2
  edge?: P2
  /** hướng nhìn ra nước (vectơ hệ hồ); không ghi thì theo pháp tuyến mép nước */
  face?: P2
  /** bề ngang bậc câu theo x của hệ nhìn: [trái, phải] */
  pad: P2
  /** mép bậc (hệ nhìn, x tăng dần) chen giữa hai đầu vuốt: doi đất có gốc cây hay cống */
  spit?: P2[]
}

type LakeSpec = {
  /** hồ (một vòng khép kín) hay sông (hai bờ chạy suốt khung, mỗi bờ từ x = -80 tới 80) */
  kind: 'pond' | 'river'
  /** điểm điều khiển mép nước: hồ: [vòng]; sông: [bờ nam (bờ bên này), bờ bắc] */
  ctrl: P2[][]
  /** hồ: cắt bờ quanh hồ làm hai đa giác đơn theo một đường thẳng; mặt đất mỗi nửa */
  split?: { axis: 'x' | 'z'; at: number; surfaces: [Surface, Surface] }
  surface: Surface
  padSurface: Surface
  seats: Partial<Record<SeatKind, SeatSpec>>
  /** quán nước: gần chỗ này trên lối đi (hệ hồ), quán lùi sau lối đi, quay mặt ra hồ */
  stall?: P2
  /** hàng xóm về nhà: đi tới đây (hệ hồ, ngoài tầm mắt) rồi khuất */
  exit: P2
}

/** doi đất có gốc cây (chỗ bóng mát) và doi đất có cống (chỗ nước vào), như hai doi đất cũ, hệ nhìn của chỗ ngồi */
const TREE_SPIT: P2[] = [[-8.2, 1], [-7.4, -2.4], [-5.8, -4.6], [-3.4, -4.5], [-2.0, -3.3], [-1.3, -1.4], [-1.3, 1]]
const CULVERT_SPIT: P2[] = [[-8.4, 1], [-6.8, -3.2], [-3.6, -3.1], [-2.8, -2.4], [-2.8, 1]]
const NARROW: P2 = [-3.5, 3.5]
const WIDE: P2 = [-10, 3.5]
const NORTH: P2 = [0, -1]

/**
 * Soi gương một hồ qua trục x = 0 (đông ↔ tây): mép nước, chỗ ngồi, quán, lối ra đều lật. Bậc câu và doi đất (hệ nhìn
 * của chỗ ngồi) giữ nguyên bên trái như hồ gốc, vì cây che, đá cống, đồ cạnh ghế (layout.ts) đặt theo doi đất bên trái.
 * Hồ mới dựng từ hồ cũ rồi chỉnh thêm (ghi đè), không phải vẽ tay lại; scene-audit.test.ts kiểm như mọi hồ.
 */
const mirrorP = ([x, z]: P2): P2 => [0 - x, z]
function mirrorSeat(s: SeatSpec): SeatSpec {
  return {
    ...(s.near ? { near: mirrorP(s.near) } : {}),
    ...(s.edge ? { edge: mirrorP(s.edge) } : {}),
    ...(s.face ? { face: mirrorP(s.face) } : {}),
    pad: s.pad,
    ...(s.spit ? { spit: s.spit } : {}),
  }
}
function mirrorLake(l: LakeSpec, over: Partial<LakeSpec> = {}): LakeSpec {
  const seats: Partial<Record<SeatKind, SeatSpec>> = {}
  for (const k of SEAT_KIND_LIST) if (l.seats[k]) seats[k] = mirrorSeat(l.seats[k]!)
  return {
    ...l,
    ctrl: l.ctrl.map((c) => [...c].reverse().map(mirrorP)),
    ...(l.split ? { split: l.split.axis === 'x' ? { ...l.split, at: -l.split.at, surfaces: [l.split.surfaces[1], l.split.surfaces[0]] } : l.split } : {}),
    seats,
    ...(l.stall ? { stall: mirrorP(l.stall) } : {}),
    exit: mirrorP(l.exit),
    ...over,
  }
}

const BASE: Record<'fee_pond' | 'river' | 'mountain', LakeSpec> = {
  // Hồ Đồng Xanh: ao dịch vụ đào trên ruộng cũ. Bờ đập phía nam thẳng (chỗ ngồi mặc định), vụng nông có lau ở bờ
  // đông, góc sâu nhọn ở đông bắc, bờ bắc lượn (hàng xóm, quán nước cô Ba), cống nước vào ở góc tây nam, gốc sì ở bờ tây.
  fee_pond: {
    kind: 'pond',
    ctrl: [
      [
        [0, 1], [7, 1.1], [13, 0.1], [18, -2.6], [22, -5.4], [25.2, -7.8], [26.2, -11.2], [24.6, -14.6], [23.2, -18], [23.6, -21.8], [22.2, -25.6],
        [18.6, -28.4], [13, -28.2], [9, -28], [5, -28.7], [0, -30.3], [-5, -29.9], [-8.5, -28.4], [-11, -28], [-14.6, -27.4], [-18.8, -25.6],
        [-22.4, -22], [-24.2, -17], [-23.8, -12.4], [-22, -7.6], [-18.6, -3.6], [-13.2, -0.8], [-6.5, 0.8],
      ],
    ],
    split: { axis: 'x', at: 1.3, surfaces: ['grass', 'grass'] },
    surface: 'grass',
    padSurface: 'paved',
    seats: {
      open: { edge: [0, 1], face: NORTH, pad: NARROW },
      inlet: { near: [-17.2, -3.0], pad: WIDE, spit: CULVERT_SPIT },
      shade: { near: [-23.4, -20.4], pad: WIDE, spit: TREE_SPIT },
      deep: { near: [20.6, -27.4], pad: NARROW },
      reeds: { near: [26.1, -10.6], pad: NARROW },
    },
    stall: [2, -32.6],
    exit: [62, 6],
  },
  // Bến sông làng: sông uốn chữ S chảy về đông. Bờ nam là bờ làng (cầu tre, bụi tre, quán nước), bờ bắc có cửa lạch
  // đổ ra và vực xoáy ở khúc lượn ngoài (nước sâu hơn). Hai đầu sông nối vào khúc sông chảy tiếp của phông xa.
  river: {
    kind: 'river',
    ctrl: [
      [[-80, 1], [-62, 0.6], [-45, -1.0], [-32, -2.6], [-20, -2.2], [-9, -0.3], [0, 1], [8, 1.3], [16, 0.7], [24, -0.8], [34, -1.2], [48, 0.2], [64, 1.2], [80, 1]],
      [[-80, -28], [-64, -29], [-48, -27.6], [-34, -26.2], [-24, -25.6], [-15, -26.8], [-9.5, -27.9], [-3, -28.4], [4, -28.3], [9, -28], [13, -28.2], [20, -29.6], [28, -31], [38, -31.1], [52, -29.6], [66, -28.4], [80, -28]],
    ],
    surface: 'grass',
    padSurface: 'grass',
    seats: {
      open: { edge: [0, 1], face: NORTH, pad: [-3.5, 7.5] },
      inlet: { near: [-22.5, -25.7], pad: WIDE, spit: CULVERT_SPIT },
      shade: { near: [24.5, -0.8], pad: WIDE, spit: TREE_SPIT },
      deep: { near: [30, -31], pad: NARROW },
    },
    stall: [-27, 2],
    exit: [78, 4.6],
  },
  // Hồ núi Mây: hồ thung lũng dài, bờ bắc đá dưới vách núi, suối đổ vào ở góc tây bắc, rặng thông ở bờ đông,
  // vịnh lau cạn ở góc tây nam; bờ nam cỏ, chỗ ngồi mặc định trên mỏm đá.
  mountain: {
    kind: 'pond',
    ctrl: [
      [
        [0, 1], [6, 0.7], [11, -0.6], [15.8, -3.2], [19.6, -7.2], [21.6, -11.8], [21.6, -16.6], [19.8, -21.2], [17.2, -24.6], [13.4, -27.4], [9, -28],
        [4, -28.7], [-1, -30.6], [-5.6, -30.4], [-9, -28.4], [-11.6, -28], [-15.2, -26.8], [-19.2, -23.8], [-22.4, -19.4], [-23.8, -14.6],
        [-22.8, -10.2], [-21.8, -6.2], [-24, -2.2], [-23.2, 1.6], [-19.6, 3.4], [-15.4, 2.6], [-10.8, 0.6], [-5.6, 0.7],
      ],
    ],
    split: { axis: 'z', at: -8.5, surfaces: ['rock', 'grass'] },
    surface: 'grass',
    padSurface: 'rock',
    seats: {
      open: { edge: [0, 1], face: NORTH, pad: NARROW },
      inlet: { near: [-20.6, -22.4], pad: WIDE, spit: CULVERT_SPIT },
      shade: { near: [21.6, -15.6], face: [-1, 0.1], pad: WIDE, spit: TREE_SPIT },
      reeds: { near: [-19.8, 3.3], face: [0.4, -1], pad: NARROW },
    },
    stall: [16.8, 1.6],
    exit: [-62, 6],
  },
}

const LAKES: Record<Theme, LakeSpec> = {
  ...BASE,
  // Hồ Đầm Sen: hồ dịch vụ rộng cạnh đầm sen cũ. Dáng hồ Đồng Xanh soi gương (bờ kè đá phía nam, máng nước vào ở góc
  // đông nam, gốc bàng bờ đông, lòng hồ sâu ở tây bắc, bãi sen kín vụng tây); khác nhau ở sen, cây, màu (layout.ts).
  lotus: mirrorLake(BASE.fee_pond),
  // Hồ Vực Rồng: moong đá bỏ hoang. Dáng hồ núi Mây soi gương, bờ toàn đá dưới vách (layout.ts dựng vách đá quanh
  // bờ bắc và hai bên); ống bơm ở góc đông bắc, mái tôn bờ tây, chân vách đá giữa bờ bắc.
  quarry: (() => {
    const m = mirrorLake(BASE.mountain, { split: { axis: 'z', at: -8.5, surfaces: ['rock', 'rock'] }, surface: 'rock' })
    const { reeds: _reeds, ...seats } = m.seats
    void _reeds
    return { ...m, seats: { ...seats, deep: { near: [1.5, -30.4], pad: NARROW } } }
  })(),
  // Sông Amazon: sông rộng (~37 m) nước nâu đục giữa rừng mưa, chảy về đông. Bờ nam: bến gỗ (chỗ mặc định), gốc cây
  // to ven rừng; bờ bắc (bờ bên kia, nơi thú ra uống nước): lạch rừng đổ ra, khúc sâu ở bờ lở. Không quán, không làng.
  amazon: {
    kind: 'river',
    ctrl: [
      [[-80, 1.2], [-62, 0.4], [-46, -1.4], [-33, -2.4], [-21, -1.6], [-10, -0.2], [0, 1], [9, 1.2], [18, 0.4], [27, -1.2], [38, -1.6], [52, -0.2], [66, 1], [80, 0.8]],
      [[-80, -37], [-64, -38.4], [-48, -36.6], [-34, -35], [-24, -34.4], [-14, -35.6], [-6, -36.8], [2, -37.4], [10, -37], [18, -37.6], [26, -39], [36, -39.8], [50, -38.6], [66, -37.2], [80, -37.6]],
    ],
    surface: 'grass',
    padSurface: 'grass',
    seats: {
      open: { edge: [0, 1], face: NORTH, pad: [-3.5, 4.5] },
      inlet: { near: [-22, -34.4], pad: WIDE, spit: CULVERT_SPIT },
      shade: { near: [27, -1.2], pad: WIDE, spit: TREE_SPIT },
      deep: { near: [34, -39.6], pad: NARROW },
    },
    exit: [78, 4.6],
  },
}

/** Kiểu chỗ ngồi có ở địa điểm này (mỗi kiểu một chỗ, khớp locations.json: scene-audit.test.ts kiểm). */
export const seatKindsOf = (theme: Theme): SeatKind[] => SEAT_KIND_LIST.filter((k) => LAKES[theme].seats[k])

// ---------------------------------------------------------------- hình học

const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Đường cong Catmull-Rom hướng tâm qua các điểm (không vòng xoắn ở chỗ điểm dày điểm thưa), mỗi đoạn ~step m. */
function spline(pts: readonly P2[], closed: boolean, step = 0.6): P2[] {
  const n = pts.length
  const at = (i: number): P2 => {
    if (closed) return pts[((i % n) + n) % n]!
    if (i < 0) return [2 * pts[0]![0] - pts[1]![0], 2 * pts[0]![1] - pts[1]![1]]
    if (i >= n) return [2 * pts[n - 1]![0] - pts[n - 2]![0], 2 * pts[n - 1]![1] - pts[n - 2]![1]]
    return pts[i]!
  }
  const out: P2[] = []
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    const t1 = Math.sqrt(Math.max(1e-6, dist(p0, p1)))
    const t2 = t1 + Math.sqrt(Math.max(1e-6, dist(p1, p2)))
    const t3 = t2 + Math.sqrt(Math.max(1e-6, dist(p2, p3)))
    const m = Math.max(2, Math.ceil(dist(p1, p2) / step))
    for (let k = 0; k < m; k++) {
      const t = t1 + ((t2 - t1) * k) / m
      const lerp = (a: P2, b: P2, ta: number, tb: number): P2 => {
        const u = (t - ta) / (tb - ta)
        return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
      }
      const a1 = lerp(p0, p1, 0, t1)
      const a2 = lerp(p1, p2, t1, t2)
      const a3 = lerp(p2, p3, t2, t3)
      const b1 = lerp(a1, a2, 0, t2)
      const b2 = lerp(a2, a3, t1, t3)
      out.push(lerp(b1, b2, t1, t2))
    }
  }
  if (!closed) out.push(pts[n - 1]!)
  return out
}

export function inPolygon(pts: readonly P2[], x: number, z: number) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i]!
    const [xj, zj] = pts[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax
  const dz = bz - az
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(px - ax - t * dx, pz - az - t * dz)
}

/** Khoảng cách từ điểm tới một đường gấp khúc (khép kín hay không). */
export function polylineDistance(pts: readonly P2[], closed: boolean, x: number, z: number) {
  let d = Infinity
  for (let i = closed ? 0 : 1, j = closed ? pts.length - 1 : 0; i < pts.length; j = i++) d = Math.min(d, segDist(x, z, pts[j]![0], pts[j]![1], pts[i]![0], pts[i]![1]))
  return d
}

/** Pháp tuyến tại đỉnh i của đường gấp khúc (đã chuẩn hoá), xoay trái so với chiều đi. */
function normalAt(pts: readonly P2[], closed: boolean, i: number, span = 2): P2 {
  const n = pts.length
  const a = closed ? pts[(i - span + n) % n]! : pts[Math.max(0, i - span)]!
  const b = closed ? pts[(i + span) % n]! : pts[Math.min(n - 1, i + span)]!
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const l = Math.hypot(dx, dz) || 1
  return [-dz / l, dx / l]
}

// ---------------------------------------------------------------- dựng hồ

/** Một chỗ ngồi đã dựng: hệ nhìn của chỗ (seatPose), mép nước (hệ hồ), hướng nhìn ra nước. */
export type SeatGeo = { kind: SeatKind; pose: Pose; edge: P2; face: P2 }

export type LakeGeo = {
  theme: Theme
  /** mép nước trơn trước khi khoét bậc câu (đường cơ sở cho lối đi, cây cỏ, sơ đồ) */
  smooth: { pts: P2[]; closed: boolean }[]
  /** mép nước thật (có bậc câu, doi đất): mỗi đường một bờ */
  shore: { pts: P2[]; closed: boolean }[]
  /** mặt nước (để vẽ sơ đồ, đặt sen): hồ: vòng mép nước; sông: lòng sông giữa hai bờ trong khung */
  water: P2[]
  lands: Land[]
  seats: SeatGeo[]
  /** lối đi của người quanh hồ (hồ: một vòng; sông: mỗi bờ một lối) */
  lanes: { pts: P2[]; closed: boolean }[]
  stall: Pose | null
  exit: P2
}

/** Hướng của chỗ ngồi: pháp tuyến mép nước trơn quay ra nước tại điểm gần `near` nhất. */
function placeSeat(kind: SeatKind, spec: SeatSpec, smooth: LakeGeo['smooth'], inWater: (x: number, z: number) => boolean): SeatGeo {
  let edge: P2
  let face: P2
  if (spec.edge && spec.face) {
    edge = spec.edge
    face = spec.face
  } else {
    let best = { d: Infinity, line: 0, i: 0 }
    smooth.forEach((l, li) => l.pts.forEach((p, i) => {
      const d = dist(p, spec.near!)
      if (d < best.d) best = { d, line: li, i }
    }))
    const line = smooth[best.line]!
    edge = line.pts[best.i]!
    const n = normalAt(line.pts, line.closed, best.i, 4)
    face = inWater(edge[0] + n[0] * 1.5, edge[1] + n[1] * 1.5) ? n : [-n[0], -n[1]]
    if (spec.face) {
      const l = Math.hypot(spec.face[0], spec.face[1])
      face = [spec.face[0] / l, spec.face[1] / l]
    }
  }
  // hệ nhìn: mép ở (0, 1), mặt nhìn (0, -1) → hệ hồ: mép ở `edge`, nhìn theo `face`
  const ry = Math.atan2(-face[0], -face[1]) + 0 // + 0: không có -0
  return { kind, pose: { x: edge[0] - Math.sin(ry), z: edge[1] - Math.cos(ry), ry }, edge, face }
}

type Cut = { a: number; b: number; ca: P2; cb: P2; shore: P2[]; hole: P2[]; pad: P2[]; kind: SeatKind }

/**
 * Khoét bậc câu của một chỗ ngồi vào một đường mép nước: tìm đoạn mép nằm trong bề ngang bậc (hệ nhìn), thay đoạn đó
 * bằng mép bậc thẳng ở z = NEAR_EDGE_Z (vuốt hai đầu, chen doi đất nếu có). Trả về chỉ số đoạn bị thay, mép nước mới
 * (shore), đường bờ cao bao quanh bậc (hole) và đa giác bậc câu (pad), cả ba ở hệ hồ.
 */
function cutPad(pts: readonly P2[], closed: boolean, seat: SeatGeo, spec: SeatSpec): Cut {
  const [x0, x1] = spec.pad
  const local = pts.map(([x, z]) => toView(seat.pose, x, z))
  const n = pts.length
  let k = 0
  local.forEach(([x, z], i) => {
    if (Math.hypot(x, z - NEAR_EDGE_Z) < Math.hypot(local[k]![0], local[k]![1] - NEAR_EDGE_Z)) k = i
  })
  const inside = (i: number) => {
    const [x, z] = local[i]!
    return x > x0 && x < x1 && Math.abs(z - NEAR_EDGE_Z) < 7
  }
  const idx = (i: number) => (closed ? (i + n) % n : i)
  let a = k
  let b = k
  while (inside(idx(a - 1))) a--
  while (inside(idx(b + 1))) b++
  if (!closed && (a <= 0 || b >= n - 1)) throw new Error(`seat ${seat.kind}: pad runs off the shoreline`)
  // điểm cắt trên hai cạnh đi ra khỏi bề ngang bậc
  const cross = (inI: number, outI: number): { p: P2; side: 0 | 1 } => {
    const [ix, iz] = local[idx(inI)]!
    const [ox, oz] = local[idx(outI)]!
    const side = ox <= x0 ? 0 : ox >= x1 ? 1 : null
    if (side === null) throw new Error(`seat ${seat.kind}: shoreline leaves the pad sideways at (${ox.toFixed(1)}, ${oz.toFixed(1)})`)
    const bx = side ? x1 : x0
    const t = (bx - ix) / (ox - ix)
    return { p: [bx, iz + (oz - iz) * t], side }
  }
  const A = cross(a, a - 1)
  const B = cross(b, b + 1)
  if (A.side === B.side) throw new Error(`seat ${seat.kind}: both pad ends on the same side`)
  const front: P2[] = [[x0 + PAD_TAPER, NEAR_EDGE_Z], ...(spec.spit ?? []), [x1 - PAD_TAPER, NEAR_EDGE_Z]]
  const back = NEAR_EDGE_Z + PAD_DEPTH
  for (const c of [A, B]) if (c.p[1] > back - 0.3 || c.p[1] < NEAR_EDGE_Z - 7) throw new Error(`seat ${seat.kind}: shoreline too far from the pad edge at x=${c.p[0].toFixed(1)} (z=${c.p[1].toFixed(2)})`)
  const fromA = A.side === 0 ? front : [...front].reverse()
  const L = (q: readonly P2[]) => q.map(([x, z]) => toLake(seat.pose, x, z))
  const ends = A.side === 0 ? [x0, x1] : [x1, x0]
  const c0 = A.side === 0 ? A.p : B.p
  const c1 = A.side === 0 ? B.p : A.p
  return {
    a: idx(a),
    b: idx(b),
    ca: L([A.p])[0]!,
    cb: L([B.p])[0]!,
    shore: L([A.p, ...fromA, B.p]),
    hole: L([A.p, [ends[0]!, back], [ends[1]!, back], B.p]),
    pad: L([c0, ...front, c1, [x1, back], [x0, back]]),
    kind: seat.kind,
  }
}

/** Thay các đoạn bị khoét của một đường mép nước (các đoạn không chồng nhau, không vắt qua chỗ nối vòng). */
function splice(pts: readonly P2[], cuts: Cut[], pick: 'shore' | 'hole'): P2[] {
  const sorted = [...cuts].sort((p, q) => p.a - q.a)
  const out: P2[] = []
  let i = 0
  for (const c of sorted) {
    if (c.a > c.b || c.a < i) throw new Error(`seat ${c.kind}: pad wraps or overlaps another pad`)
    while (i < c.a) out.push(pts[i++]!)
    out.push(...c[pick])
    i = c.b + 1
  }
  while (i < pts.length) out.push(pts[i++]!)
  return out
}

/** Xoay vòng khép kín cho đỉnh đầu nằm xa mọi chỗ ngồi nhất (đoạn khoét không vắt qua chỗ nối). */
function rotateAway(pts: P2[], seats: P2[]): P2[] {
  let best = 0
  let bestD = -1
  pts.forEach((p, i) => {
    const d = Math.min(...seats.map((s) => dist(p, s)))
    if (d > bestD) {
      bestD = d
      best = i
    }
  })
  return [...pts.slice(best), ...pts.slice(0, best)]
}

/**
 * Cắt bờ quanh hồ (khung PLAY_BOX trừ lỗ `hole`) làm hai đa giác đơn theo đường thẳng x = at hoặc z = at
 * (đường phải cắt lỗ đúng hai lần). Trả về [nửa x nhỏ / z nhỏ, nửa còn lại].
 */
function splitBank(hole: P2[], axis: 'x' | 'z', at: number): [P2[], P2[]] {
  const { x0, x1, z0, z1 } = PLAY_BOX
  const c = axis === 'x' ? 0 : 1
  const hits: { i: number; p: P2 }[] = []
  for (let i = 0; i < hole.length; i++) {
    const p = hole[i]!
    const q = hole[(i + 1) % hole.length]!
    if ((p[c] - at) * (q[c] - at) < 0 || (p[c] === at && q[c] !== at)) {
      const t = (at - p[c]) / (q[c] - p[c])
      hits.push({ i, p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] })
    }
  }
  if (hits.length !== 2) throw new Error(`bank split ${axis}=${at} crosses the shore ${hits.length} times`)
  const [h1, h2] = hits as [{ i: number; p: P2 }, { i: number; p: P2 }]
  const arc1: P2[] = [h1.p, ...hole.slice(h1.i + 1, h2.i + 1), h2.p]
  const arc2: P2[] = [h2.p, ...hole.slice(h2.i + 1), ...hole.slice(0, h1.i + 1), h1.p]
  const o = c === 0 ? 1 : 0 // trục còn lại
  // điểm cắt có toạ độ trục còn lại nhỏ hơn là "đầu"
  const lo = h1.p[o] < h2.p[o] ? h1.p : h2.p
  const sideOf = (arc: P2[]) => arc[Math.floor(arc.length / 2)]![c] < at
  const fromLo = (arc: P2[]) => (arc[0] === lo ? arc : [...arc].reverse())
  const less = sideOf(arc1) ? arc1 : arc2
  const more = less === arc1 ? arc2 : arc1
  const P = (a: number, b: number): P2 => (axis === 'x' ? [a, b] : [b, a])
  const [lo0, hi0] = axis === 'x' ? [z0, z1] : [x0, x1]
  const [minC, maxC] = axis === 'x' ? [x0, x1] : [z0, z1]
  const piece = (arc: P2[], edgeC: number): P2[] => [P(edgeC, lo0), P(at, lo0), ...fromLo(arc), P(at, hi0), P(edgeC, hi0)]
  return [piece(less, minC), piece(more, maxC)]
}

/** Dịch một đường gấp khúc ra phía đất `off` m (phía không có nước), làm trơn cho khỏi gãy góc. */
function offsetLine(pts: readonly P2[], closed: boolean, off: number, inWater: (x: number, z: number) => boolean): P2[] {
  let out: P2[] = pts.map((p, i) => {
    const nrm = normalAt(pts, closed, i, 3)
    const s = inWater(p[0] + nrm[0] * 1.2, p[1] + nrm[1] * 1.2) ? -1 : 1
    return [p[0] + nrm[0] * off * s, p[1] + nrm[1] * off * s] as P2
  })
  for (let pass = 0; pass < 6; pass++) {
    out = out.map((p, i) => {
      if (!closed && (i === 0 || i === out.length - 1)) return p
      const a = out[(i - 1 + out.length) % out.length]!
      const b = out[(i + 1) % out.length]!
      return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4] as P2
    })
  }
  // thưa lại cho đều, mỗi đoạn ~1 m
  const thin: P2[] = [out[0]!]
  for (const p of out) if (dist(p, thin.at(-1)!) >= 1) thin.push(p)
  if (!closed && thin.at(-1) !== out.at(-1)) thin.push(out.at(-1)!)
  return thin
}

function build(theme: Theme): LakeGeo {
  const spec = LAKES[theme]
  const closed = spec.kind === 'pond'
  const smooth = spec.ctrl.map((c) => ({ pts: spline(c, closed), closed }))
  // nước thô (trước khi khoét bậc): trong vòng hồ, hay giữa hai bờ sông
  const rawWater: P2[] = closed ? smooth[0]!.pts : [...smooth[0]!.pts, ...[...smooth[1]!.pts].reverse()]
  const inRaw = (x: number, z: number) => inPolygon(rawWater, x, z)
  const seats = seatKindsOf(theme).map((k) => placeSeat(k, spec.seats[k]!, smooth, inRaw))
  if (closed) smooth[0]!.pts = rotateAway(smooth[0]!.pts, seats.map((s) => s.edge))

  const lands: Land[] = []
  const shore: LakeGeo['shore'] = []
  const holes: P2[][] = []
  smooth.forEach((line, li) => {
    const cuts: Cut[] = []
    for (const s of seats) {
      // chỗ ngồi thuộc bờ gần nó nhất
      const mine = smooth.reduce((b, l, i) => (polylineDistance(l.pts, l.closed, ...s.edge) < polylineDistance(smooth[b]!.pts, smooth[b]!.closed, ...s.edge) ? i : b), 0)
      if (mine !== li) continue
      const c = cutPad(line.pts, line.closed, s, spec.seats[s.kind]!)
      cuts.push(c)
      // bậc có doi đất (gốc cây, cống) là bãi đất tự nhiên, không lát
      lands.push({ id: `${s.kind} seat step`, kind: 'poly', pts: c.pad, top: NEAR_BANK_Y, surface: spec.seats[s.kind]!.spit && spec.padSurface === 'paved' ? spec.surface : spec.padSurface })
    }
    shore.push({ pts: splice(line.pts, cuts, 'shore'), closed: line.closed })
    holes.push(splice(line.pts, cuts, 'hole'))
  })
  const { x0, x1, z0, z1 } = PLAY_BOX
  if (closed) {
    const sp = spec.split!
    const [lo, hi] = splitBank(holes[0]!, sp.axis, sp.at)
    lands.unshift(
      { id: sp.axis === 'x' ? 'west bank' : 'north bank', kind: 'poly', pts: lo, top: FAR_BANK_Y, surface: sp.surfaces[0] },
      { id: sp.axis === 'x' ? 'east bank' : 'south bank', kind: 'poly', pts: hi, top: FAR_BANK_Y, surface: sp.surfaces[1] },
    )
  } else {
    // bờ nam: từ mép sông ra sau lưng (z1); bờ bắc: từ mép sông ra sau bờ xa (z0)
    lands.unshift(
      { id: 'south bank', kind: 'poly', pts: [...holes[0]!, [x1, z1], [x0, z1]], top: FAR_BANK_Y, surface: spec.surface },
      { id: 'north bank', kind: 'poly', pts: [...holes[1]!, [x1, z0], [x0, z0]], top: FAR_BANK_Y, surface: spec.surface },
    )
  }
  const water: P2[] = closed ? shore[0]!.pts : [...shore[0]!.pts, ...[...shore[1]!.pts].reverse()]
  const lanes = smooth.map((l) => {
    const pts = offsetLine(l.pts, l.closed, LANE_OFFSET, inRaw)
    // sông: lối đi dừng trước mép khung (hai đầu khuất xa)
    return { pts: l.closed ? pts : pts.filter(([x]) => Math.abs(x) <= 78), closed: l.closed }
  })
  let stall: Pose | null = null
  if (spec.stall) {
    // quán lùi sau lối đi: mặt trước quán (z cục bộ +) quay về phía hồ, mép trước cách lối đi ~2,6 m
    let best = { d: Infinity, line: 0, i: 0 }
    lanes.forEach((l, li) => l.pts.forEach((p, i) => {
      const d = dist(p, spec.stall!)
      if (d < best.d) best = { d, line: li, i }
    }))
    const lane = lanes[best.line]!
    const p = lane.pts[best.i]!
    let nrm = normalAt(lane.pts, lane.closed, best.i, 3)
    if (inRaw(p[0] + nrm[0] * LANE_OFFSET, p[1] + nrm[1] * LANE_OFFSET)) nrm = [-nrm[0], -nrm[1]]
    // nrm: từ lối đi ra phía xa hồ
    const back = 3.3
    stall = { x: p[0] + nrm[0] * back, z: p[1] + nrm[1] * back, ry: Math.atan2(-nrm[0], -nrm[1]) }
  }
  return { theme, smooth, shore, water, lands, seats, lanes, stall, exit: spec.exit }
}

const GEO = new Map<Theme, LakeGeo>()
/** Hình hồ của một địa điểm (tính một lần). */
export function lakeOf(theme: Theme): LakeGeo {
  let g = GEO.get(theme)
  if (!g) GEO.set(theme, (g = build(theme)))
  return g
}

/** Chỗ ngồi kiểu này ở địa điểm này; địa điểm không có kiểu đó thì về chỗ mặc định (open). */
export function seatGeo(theme: Theme, kind: SeatKind = 'open'): SeatGeo {
  const g = lakeOf(theme)
  return g.seats.find((s) => s.kind === kind) ?? g.seats.find((s) => s.kind === 'open')!
}
/** Hệ nhìn của chỗ ngồi → hệ hồ. */
export const seatPose = (theme: Theme, kind: SeatKind = 'open'): Pose => seatGeo(theme, kind).pose

// ---------------------------------------------------------------- hỏi đất, nước (hệ hồ)

const BOX = new WeakMap<Land, readonly [number, number, number, number]>()
function boxOf(l: Land) {
  let b = BOX.get(l)
  if (!b) {
    const pts = outline(l)
    BOX.set(l, (b = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))]))
  }
  return b
}

/** Điểm (x, z) có nằm trong mảnh đất không (tính cả viền). */
export function inLand(l: Land, x: number, z: number) {
  if (l.kind === 'rect') return x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1
  const b = boxOf(l)
  if (x < b[0] - 1e-9 || x > b[1] + 1e-9 || z < b[2] - 1e-9 || z > b[3] + 1e-9) return false
  return inPolygon(l.pts, x, z) || polylineDistance(l.pts, true, x, z) < 1e-9
}

/** Đỉnh của mảnh đất theo thứ tự quanh viền (hình chữ nhật cũng đổi ra đa giác). */
export function outline(l: Land): P2[] {
  if (l.kind === 'poly') return l.pts.map(([x, z]) => [x, z])
  return [
    [l.x0, l.z0],
    [l.x1, l.z0],
    [l.x1, l.z1],
    [l.x0, l.z1],
  ]
}

/** Mọi mảnh đất của địa điểm (hệ hồ): bờ quanh hồ và các bậc câu. Scene3D.tsx dựng khối đất từ đây. */
export const lakeLand = (theme: Theme): Land[] => lakeOf(theme).lands

/** Dưới điểm (x, z) của hệ hồ là gì: đất (mặt đất cao bao nhiêu) hay nước. Viền chung của hai mảnh: lấy mặt cao hơn. */
export function lakeGroundAt(theme: Theme, x: number, z: number): Ground {
  let best: Ground = { kind: 'water' }
  for (const l of lakeLand(theme)) if ((best.kind === 'water' || l.top > best.y) && inLand(l, x, z)) best = { kind: 'land', y: l.top, id: l.id }
  return best
}
export const lakeSurfaceAt = (theme: Theme, x: number, z: number) => {
  const g = lakeGroundAt(theme, x, z)
  return g.kind === 'land' ? g.y : WATER_Y
}
/** Khoảng cách (m, hệ hồ) tới mép nước gần nhất, đứng bên nào cũng vậy; xa hơn `max` thì trả về `max`. */
export function lakeShoreDistance(theme: Theme, x: number, z: number, max = 12): number {
  let d = max
  for (const l of lakeOf(theme).shore) d = Math.min(d, polylineDistance(l.pts, l.closed, x, z))
  return d
}

// ---------------------------------------------------------------- hỏi đất, nước (hệ nhìn của một chỗ ngồi)

const VIEW_CACHE = new Map<string, Land[]>()
/** Mọi mảnh đất trong hệ nhìn của chỗ ngồi (lớp gỡ lỗi, bài kiểm tra). */
export function landOf(theme: Theme, seat: SeatKind = 'open'): Land[] {
  const key = `${theme}/${seat}`
  let l = VIEW_CACHE.get(key)
  if (!l) {
    const pose = seatPose(theme, seat)
    VIEW_CACHE.set(key, (l = lakeLand(theme).map((x) => ({ id: x.id, kind: 'poly', top: x.top, surface: x.surface, pts: outline(x).map(([px, pz]) => toView(pose, px, pz)) }))))
  }
  return l
}

/** Dưới điểm (x, z) của hệ nhìn chỗ ngồi `seat` là gì. */
export function groundAt(theme: Theme, x: number, z: number, seat: SeatKind = 'open'): Ground {
  const [lx, lz] = toLake(seatPose(theme, seat), x, z)
  return lakeGroundAt(theme, lx, lz)
}

/** Mặt thứ gì đó đứng lên được (hệ nhìn): mặt đất, hoặc mặt nước. */
export const surfaceAt = (theme: Theme, x: number, z: number, seat: SeatKind = 'open') => {
  const g = groundAt(theme, x, z, seat)
  return g.kind === 'land' ? g.y : WATER_Y
}

/** Khoảng cách (m) từ (x, z) của hệ nhìn tới mép nước gần nhất. Xa hơn `max` thì trả về `max`. */
export function shoreDistance(theme: Theme, x: number, z: number, seat: SeatKind = 'open', max = 12): number {
  const [lx, lz] = toLake(seatPose(theme, seat), x, z)
  return lakeShoreDistance(theme, lx, lz, max)
}

// ---------------------------------------------------------------- mốc cho sinh vật ghé qua

/**
 * Mốc quanh chỗ đang ngồi (hệ hồ, nơi Scene3D.tsx đặt thú ghé qua): mép nước dưới chân người câu, điểm giữa hồ trước
 * mặt, mép bờ bên kia theo hướng nhìn (nơi trâu lội, nai uống nước), và hướng nhìn ra nước (radian, 0 = +z).
 * Dùng để neo lại đường đi của thú (visitors.ts) theo chỗ ngồi thay vì toạ độ cố định quanh hồ cũ.
 */
export function lakeAnchors(theme: Theme, seat: SeatKind = 'open') {
  const s = seatGeo(theme, seat)
  const ray = (t: number): P2 => [s.edge[0] + s.face[0] * t, s.edge[1] + s.face[1] * t]
  let far = 0
  for (let t = 0.5; t < 120; t += 0.25) {
    const [x, z] = ray(t)
    if (lakeGroundAt(theme, x, z).kind === 'land') {
      far = t
      break
    }
  }
  return { pose: s.pose, nearShore: s.edge, water: ray(far / 2), farShore: ray(far), across: far, facing: Math.atan2(s.face[0], s.face[1]) }
}

const ANCHORS = new Map<string, { farEdge: (x: number) => number; surface: (x: number, z: number) => number }>()
/**
 * Neo cho trâu, nai, khỉ ghé qua (visitors.ts VisitorAnchor), hệ nhìn của chỗ ngồi: z của mép bờ bên kia ngay trước
 * mặt tại x (dò từ chân người câu ra theo z âm, lấy chỗ đầu tiên gặp đất, chính xác tới 1 cm) và mặt đất ở đó.
 */
export function visitorAnchor(theme: Theme, seat: SeatKind = 'open') {
  const key = `${theme}/${seat}`
  let a = ANCHORS.get(key)
  if (!a) {
    const memo = new Map<number, number>()
    const farEdge = (x: number) => {
      const k = Math.round(x * 100)
      let z = memo.get(k)
      if (z === undefined) {
        let lo = -6 // qua khỏi doi đất, bãi lau của chính chỗ ngồi (tới z ≈ -4,6)
        while (lo > -120 && groundAt(theme, x, lo - 0.25, seat).kind === 'water') lo -= 0.25
        let hi = lo - 0.25 // đất
        for (let i = 0; i < 6; i++) {
          const m = (lo + hi) / 2
          if (groundAt(theme, x, m, seat).kind === 'water') lo = m
          else hi = m
        }
        memo.set(k, (z = (lo + hi) / 2))
      }
      return z
    }
    ANCHORS.set(key, (a = { farEdge, surface: (x: number, z: number) => surfaceAt(theme, x, z, seat) }))
  }
  return a
}
