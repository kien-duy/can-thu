/**
 * Đất và nước của cảnh 3D, mô tả bằng hình đơn giản: mỗi mảnh đất là một hình chữ nhật hay đa giác (nhìn từ trên
 * xuống, mặt phẳng x–z) với một độ cao mặt đất. Chỗ nào không có đất là nước (mặt nước ở y = WATER_Y).
 *
 * Một mô tả dùng cho cả hai việc: Scenery trong Scene3D.tsx dựng khối đất từ đúng các hình này, còn bài kiểm tra
 * cảnh (scene-audit.test.ts, audit.ts) và lớp gỡ lỗi ?debug=scene hỏi groundAt() xem dưới chân mỗi vật là đất
 * hay nước. Hình vẽ và bài kiểm tra vì vậy không bao giờ lệch nhau.
 *
 * Hàm thuần (không đụng three, không đụng DOM).
 */
import type { Theme } from './layout'

export type SeatKind = 'open' | 'inlet' | 'shade' | 'deep' | 'reeds'

/** Kiểu mặt đất, quyết định màu khối đất (Scene3D.tsx). */
export type Surface = 'grass' | 'paved' | 'rock'

type Base = { id: string; top: number; surface: Surface }
/** x0 < x1, z0 < z1 */
export type RectLand = Base & { kind: 'rect'; x0: number; x1: number; z0: number; z1: number }
/** Đa giác lồi hay lõm đều được, đỉnh [x, z] theo thứ tự quanh viền. */
export type PolyLand = Base & { kind: 'poly'; pts: readonly (readonly [number, number])[] }
export type Land = RectLand | PolyLand

export type Ground = { kind: 'land'; y: number; id: string } | { kind: 'water' }

export const WATER_Y = 0
/** Mặt đất bờ gần (chỗ người chơi ngồi) và bờ xa (hàng xóm, ô dù). */
export const NEAR_BANK_Y = 0.2
export const FAR_BANK_Y = 0.6
/** Đáy các khối đất (chìm dưới mặt nước, không thấy). */
export const LAND_BOTTOM = -1.2

/** Mép nước bờ gần: người chơi ngồi ngay sau mép này. */
export const NEAR_EDGE_Z = 1
/** Mép nước bờ xa. */
export const FAR_EDGE_Z = -28

// ---------------------------------------------------------------- đất theo địa điểm

const W = 80 // nửa bề ngang: đủ rộng để không thấy mép ở góc rộng
const BACK = 9 // sau lưng người chơi
const FAR_BACK = -48

const rect = (id: string, x0: number, x1: number, z0: number, z1: number, top: number, surface: Surface): RectLand => ({ id, kind: 'rect', x0, x1, z0, z1, top, surface })
const poly = (id: string, pts: [number, number][], top: number, surface: Surface): PolyLand => ({ id, kind: 'poly', pts, top, surface })

/** Bờ xa: hàng xóm ngồi, ô dù, rừng cây; kéo ra sau đủ xa cho vách đá hồ núi. */
const farBank = rect('far bank', -W, W, FAR_BACK, FAR_EDGE_Z, FAR_BANK_Y, 'grass')

/**
 * Bờ hai bên của hồ (hồ dịch vụ, hồ núi): nối liền bờ xa, chạy ra sau lưng người chơi. Lòng hồ hẹp ở phía người
 * câu, rộng dần về bờ xa, để hàng xóm ngồi ở bờ xa (x tới ±15) vẫn quay mặt ra nước.
 */
const POND_NEAR = 10
const POND_FAR = 18

const LAND: Record<Theme, Land[]> = {
  // Hồ Đồng Xanh: ao dịch vụ đào hình thang, bờ đắp bao quanh; chỗ người câu là bậc lát đá thấp sát mặt nước
  fee_pond: [
    farBank,
    poly('left bank', [[-W, FAR_EDGE_Z], [-POND_FAR, FAR_EDGE_Z], [-POND_NEAR, NEAR_EDGE_Z], [-POND_NEAR, BACK], [-W, BACK]], FAR_BANK_Y, 'grass'),
    poly('right bank', [[W, FAR_EDGE_Z], [POND_FAR, FAR_EDGE_Z], [POND_NEAR, NEAR_EDGE_Z], [POND_NEAR, BACK], [W, BACK]], FAR_BANK_Y, 'grass'),
    rect('angler step', -POND_NEAR, POND_NEAR, NEAR_EDGE_Z, BACK, NEAR_BANK_Y, 'paved'),
  ],
  // Bến sông làng: sông chảy ngang trước mặt, hai bờ sông chạy suốt bề ngang (bờ bên này và bờ bên kia)
  river: [farBank, rect('near bank', -W, W, NEAR_EDGE_Z, BACK, NEAR_BANK_Y, 'grass')],
  // Hồ núi Mây: hồ trong thung lũng, hai bên là bờ đá lẫn cỏ lượn không đều
  mountain: [
    farBank,
    poly('left rocky bank', [[-W, FAR_EDGE_Z], [-18.6, FAR_EDGE_Z], [-16.6, -23], [-15.8, -16], [-12.8, -9], [-11.6, -3.5], [-11.2, NEAR_EDGE_Z], [-11.2, BACK], [-W, BACK]], FAR_BANK_Y, 'rock'),
    poly('right rocky bank', [[W, FAR_EDGE_Z], [18.4, FAR_EDGE_Z], [16.2, -22], [15.4, -15.5], [13.2, -9.5], [11.8, -4], [11.2, NEAR_EDGE_Z], [11.2, BACK], [W, BACK]], FAR_BANK_Y, 'rock'),
    rect('near bank', -11.2, 11.2, NEAR_EDGE_Z, BACK, NEAR_BANK_Y, 'grass'),
  ],
}

/**
 * Mỗi chỗ ngồi là một khúc bờ khác: gốc cây và cống nước nằm trên một doi đất nhô ra bên trái (cây mọc trên đất,
 * cống chui ra từ bờ), không mọc giữa nước như trước.
 */
const SEAT_LAND: Partial<Record<SeatKind, Land[]>> = {
  shade: [poly('tree spit', [[-1.3, NEAR_EDGE_Z + 0.5], [-1.3, -1.4], [-2.0, -3.3], [-3.4, -4.5], [-5.8, -4.6], [-7.4, -2.4], [-8.2, NEAR_EDGE_Z + 0.5]], NEAR_BANK_Y, 'grass')],
  inlet: [poly('culvert spit', [[-2.8, NEAR_EDGE_Z + 0.5], [-2.8, -2.4], [-3.6, -3.1], [-6.8, -3.2], [-8.4, NEAR_EDGE_Z + 0.5]], NEAR_BANK_Y, 'grass')],
}

const CACHE = new Map<string, Land[]>()
/** Mọi mảnh đất của một địa điểm ở một chỗ ngồi. */
export function landOf(theme: Theme, seat: SeatKind = 'open'): Land[] {
  const key = `${theme}/${seat}`
  let l = CACHE.get(key)
  if (!l) CACHE.set(key, (l = [...LAND[theme], ...(SEAT_LAND[seat] ?? [])]))
  return l
}

// ---------------------------------------------------------------- hình học

function inPoly(pts: PolyLand['pts'], x: number, z: number) {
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

/** Điểm (x, z) có nằm trong mảnh đất không (tính cả viền). */
export function inLand(l: Land, x: number, z: number) {
  if (l.kind === 'rect') return x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1
  return inPoly(l.pts, x, z) || distToLand(l, x, z) < 1e-9
}

/** Đỉnh của mảnh đất theo thứ tự quanh viền (hình chữ nhật cũng đổi ra đa giác). */
export function outline(l: Land): [number, number][] {
  if (l.kind === 'poly') return l.pts.map(([x, z]) => [x, z])
  return [
    [l.x0, l.z0],
    [l.x1, l.z0],
    [l.x1, l.z1],
    [l.x0, l.z1],
  ]
}

/** Khoảng cách từ điểm tới viền mảnh đất. */
function distToLand(l: Land, x: number, z: number) {
  const pts = outline(l)
  let d = Infinity
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) d = Math.min(d, segDist(x, z, pts[j]![0], pts[j]![1], pts[i]![0], pts[i]![1]))
  return d
}

/** Dưới điểm (x, z) là gì: đất (và mặt đất cao bao nhiêu) hay nước. Hai mảnh chồng nhau thì lấy mặt cao hơn. */
export function groundAt(theme: Theme, x: number, z: number, seat: SeatKind = 'open'): Ground {
  let best: Ground = { kind: 'water' }
  for (const l of landOf(theme, seat)) if (inLand(l, x, z) && (best.kind === 'water' || l.top > best.y)) best = { kind: 'land', y: l.top, id: l.id }
  return best
}

/** Mặt thứ gì đó đứng lên được: mặt đất, hoặc mặt nước. */
export const surfaceAt = (theme: Theme, x: number, z: number, seat: SeatKind = 'open') => {
  const g = groundAt(theme, x, z, seat)
  return g.kind === 'land' ? g.y : WATER_Y
}

/**
 * Mép nước bên trái và bên phải ở độ sâu z (theo chỗ ngồi mở, không doi đất): [x trái, x phải]. Bến sông không
 * có bờ hai bên thì trả về [-W, W].
 */
export function waterSpan(theme: Theme, z: number): [number, number] {
  const edge = (dir: number) => {
    for (let x = 0; Math.abs(x) < W; x += dir * 0.05) if (groundAt(theme, x, z).kind === 'land') return x
    return dir * W
  }
  return [edge(-1), edge(1)]
}

/**
 * Khoảng cách (m) từ (x, z) tới mép nước gần nhất, đứng bên nào cũng vậy (đang ở dưới nước thì tới bờ gần nhất,
 * đang ở trên bờ thì tới chỗ nước gần nhất). Xa hơn `max` thì trả về `max`.
 */
export function shoreDistance(theme: Theme, x: number, z: number, seat: SeatKind = 'open', max = 12): number {
  const lands = landOf(theme, seat)
  if (groundAt(theme, x, z, seat).kind === 'water') return Math.min(max, ...lands.map((l) => distToLand(l, x, z)))
  // trên bờ: các mảnh đất nối nhau nên viền một mảnh chưa chắc là mép nước; dò vòng tròn lớn dần tìm nước
  const DIRS = 48
  for (let r = 0.05; r <= max; r += 0.05) {
    for (let i = 0; i < DIRS; i++) {
      const a = (i / DIRS) * Math.PI * 2
      if (groundAt(theme, x + Math.cos(a) * r, z + Math.sin(a) * r, seat).kind === 'water') return r
    }
  }
  return max
}
