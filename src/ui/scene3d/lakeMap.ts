/**
 * Sơ đồ hồ (LakeMap.tsx) vẽ từ đúng hình hồ của cảnh 3D (terrain.ts): chiếu hệ hồ (mét, nhìn từ trên xuống, bắc ở
 * trên) vào khung sơ đồ 100 × 70, giữ đúng tỉ lệ. Chỗ ngồi, quán nước, lối đi, cây, lau, cống, chỗ nước sâu đều lấy
 * từ cùng nguồn với cảnh 3D, nên chỗ "Góc sâu cuối hồ" trên sơ đồ là đúng chỗ người câu ngồi khi chọn chỗ đó.
 *
 * Hàm thuần (không đụng DOM, không đụng three).
 */
import { allSeatModels, CULVERT, sceneryModels } from './layout'
import { stallPose } from './stall'
import { lakeGroundAt, lakeLand, lakeOf, outline, type P2, polylineDistance, type SeatKind, seatPose, type Surface, type Theme, toLake } from './terrain'
import { npcSeatSpot } from './walkways'

export const MAP_W = 100
export const MAP_H = 70
export type MapPt = { x: number; y: number }

type Frame = { x0: number; z0: number; k: number }
const FRAMES = new Map<Theme, Frame>()

/** Khung chiếu: ôm hồ (sông: khúc có chỗ ngồi), lối đi và quán, chừa lề; cùng tỉ lệ hai trục, căn giữa. */
function frameOf(theme: Theme): Frame {
  let f = FRAMES.get(theme)
  if (f) return f
  const g = lakeOf(theme)
  const pts: P2[] = [...g.lanes.flatMap((l) => l.pts), ...g.seats.map((s) => s.edge)]
  if (g.stall) pts.push([g.stall.x, g.stall.z])
  let xs = pts.map((p) => p[0])
  if (g.lanes.some((l) => !l.closed)) {
    // sông chảy suốt khung: chỉ lấy khúc có chỗ ngồi, quán
    const near = [...g.seats.map((s) => s.edge[0]), ...(g.stall ? [g.stall.x] : [])]
    xs = [Math.min(...near) - 10, Math.max(...near) + 10]
  }
  const zs = pts.filter((p) => p[0] >= Math.min(...xs) && p[0] <= Math.max(...xs)).map((p) => p[1])
  const pad = 5
  const x0 = Math.min(...xs) - pad
  const x1 = Math.max(...xs) + pad
  const z0 = Math.min(...zs) - pad
  const z1 = Math.max(...zs) + pad
  const k = Math.min(MAP_W / (x1 - x0), MAP_H / (z1 - z0))
  f = { k, x0: (x0 + x1) / 2 - MAP_W / 2 / k, z0: (z0 + z1) / 2 - MAP_H / 2 / k }
  FRAMES.set(theme, f)
  return f
}

/** Điểm hệ hồ → sơ đồ. */
export function toMap(theme: Theme, x: number, z: number): MapPt {
  const f = frameOf(theme)
  return { x: (x - f.x0) * f.k, y: (z - f.z0) * f.k }
}
/** Điểm sơ đồ → hệ hồ. */
export function fromMap(theme: Theme, p: MapPt): P2 {
  const f = frameOf(theme)
  return [p.x / f.k + f.x0, p.y / f.k + f.z0]
}
/** Mét trên sơ đồ (để vẽ cỡ thật). */
export const mapScale = (theme: Theme) => frameOf(theme).k

/** Chỗ ngồi trên sơ đồ: chỗ người câu ngồi trên bậc câu (cùng chỗ hàng xóm ngồi khi họ chiếm chỗ đó). */
export const seatMapPoint = (theme: Theme, kind: SeatKind) => toMap(theme, ...npcSeatSpot(theme, kind).at)
/** Quán nước trên sơ đồ. */
export function stallMapPoint(theme: Theme): MapPt | null {
  const p = stallPose(theme)
  return p ? toMap(theme, p.x, p.z) : null
}

const path = (theme: Theme, pts: readonly P2[], closed: boolean) => {
  const q = pts.map(([x, z]) => toMap(theme, x, z))
  return `M${q.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L')}${closed ? ' Z' : ''}`
}

export type MapArtData = {
  /** mảnh đất (vẽ đè lên nền nước): bờ quanh hồ, bậc câu */
  lands: { d: string; surface: Surface; step: boolean }[]
  /** mặt nước (vẽ trên nền đất) */
  water: string
  /** mép nước (viền) */
  shore: string[]
  /** lối đi quanh hồ (nét đứt) */
  lanes: string[]
  trees: { x: number; y: number; r: number; kind: 'round' | 'pine' | 'bamboo' | 'palm' }[]
  rocks: { x: number; y: number; r: number }[]
  lilies: { x: number; y: number; r: number }[]
  reeds: { x: number; y: number }[]
  /** dòng nước chảy vào hồ ở chỗ cống / suối / lạch */
  inflow: string | null
  /** vùng nước sâu trước chỗ nước sâu */
  deep: { x: number; y: number; rx: number; ry: number; rot: number } | null
  /** mũi tên dòng chảy (sông) */
  flow: { x: number; y: number }[]
}

const ARTS = new Map<Theme, MapArtData>()
/** Mọi nét vẽ của sơ đồ một địa điểm (tính một lần). */
export function mapArt(theme: Theme): MapArtData {
  let a = ARTS.get(theme)
  if (a) return a
  const g = lakeOf(theme)
  const k = mapScale(theme)
  const at = (x: number, z: number) => toMap(theme, x, z)
  const models = [...sceneryModels(theme, 'medium'), ...allSeatModels(theme)]
  const trees: MapArtData['trees'] = []
  const rocks: MapArtData['rocks'] = []
  const lilies: MapArtData['lilies'] = []
  const reeds: MapArtData['reeds'] = []
  for (const p of models) {
    const q = at(p.x, p.z)
    if (p.m.startsWith('tree_') || p.m === 'crops_bambooStageB') {
      const kind = p.m.startsWith('tree_pine') ? 'pine' : p.m.startsWith('tree_palm') ? 'palm' : p.m.startsWith('crops') ? 'bamboo' : 'round'
      trees.push({ ...q, r: Math.max(1.1, Math.min(3, p.h * 0.32 * k)), kind })
    } else if (p.m.startsWith('rock_') || p.m.startsWith('stone_')) rocks.push({ ...q, r: Math.max(0.5, Math.min(2.4, p.h * (p.tag === 'cliff' ? 0.3 : 0.6) * k)) })
    else if (p.m.startsWith('lily_')) lilies.push({ ...q, r: Math.max(0.5, p.h * 3 * k) })
    else if (p.m === 'plant_flatTall') reeds.push(q)
  }
  let inflow: string | null = null
  if (g.seats.some((s) => s.kind === 'inlet')) {
    const pose = seatPose(theme, 'inlet')
    // nước chảy vào từ sau cống, xuyên qua bờ, đổ ra miệng cống
    const pts: P2[] = [[CULVERT.x - 9, CULVERT.z + 9], [CULVERT.x - 5, CULVERT.z + 4], [CULVERT.x - 1.5, CULVERT.z + 0.5], [CULVERT.x + CULVERT.foamX, CULVERT.z]].map(([x, z]) => toLake(pose, x!, z!))
    inflow = path(theme, pts, false)
  }
  let deep: MapArtData['deep'] = null
  if (g.seats.some((s) => s.kind === 'deep')) {
    const pose = seatPose(theme, 'deep')
    const c = toLake(pose, 0.2, -9)
    deep = { ...at(...c), rx: 4.5 * k, ry: 7.5 * k, rot: (-pose.ry * 180) / Math.PI }
  }
  const flow: MapArtData['flow'] = []
  if (theme === 'river') {
    for (const x of [-30, 0, 30]) {
      let zs = 0
      let n = 0
      for (let z = -40; z < 10; z += 0.5)
        if (lakeGroundAt(theme, x, z).kind === 'water') {
          zs += z
          n++
        }
      flow.push(at(x, zs / Math.max(1, n)))
    }
  }
  a = {
    lands: lakeLand(theme).map((l) => ({ d: path(theme, outline(l), true), surface: l.surface, step: l.id.endsWith('seat step') })),
    water: path(theme, g.water, true),
    shore: g.shore.map((s) => path(theme, s.pts, s.closed)),
    lanes: g.lanes.map((l) => path(theme, l.pts, l.closed)),
    trees,
    rocks,
    lilies,
    reeds,
    inflow,
    deep,
    flow,
  }
  ARTS.set(theme, a)
  return a
}

/**
 * Điểm bấm trên sơ đồ → chỗ người đi tới được: trên bờ thì giữ nguyên (trong khung sơ đồ), rơi xuống nước thì ra chỗ
 * gần nhất trên lối đi quanh hồ (người không đi trên nước).
 */
export function shoreClamp(theme: Theme, p: MapPt): MapPt {
  const q = { x: Math.min(MAP_W - 3, Math.max(3, p.x)), y: Math.min(MAP_H - 3, Math.max(3, p.y)) }
  const [x, z] = fromMap(theme, q)
  if (lakeGroundAt(theme, x, z).kind === 'land') return q
  let best: P2 = [x, z]
  let bestD = Infinity
  for (const l of lakeOf(theme).lanes) {
    const n = l.pts.length
    for (let i = 0; i < (l.closed ? n : n - 1); i++) {
      const a = l.pts[i]!
      const b = l.pts[(i + 1) % n]!
      const dx = b[0] - a[0]
      const dz = b[1] - a[1]
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)))
      const c: P2 = [a[0] + dx * t, a[1] + dz * t]
      const d = Math.hypot(c[0] - x, c[1] - z)
      if (d < bestD) {
        bestD = d
        best = c
      }
    }
  }
  const m = toMap(theme, ...best)
  return { x: Math.min(MAP_W - 3, Math.max(3, m.x)), y: Math.min(MAP_H - 3, Math.max(3, m.y)) }
}

/** Điểm sơ đồ có nằm trên nước không (bài kiểm tra). */
export const mapIsWater = (theme: Theme, p: MapPt) => lakeGroundAt(theme, ...fromMap(theme, p)).kind === 'water'
/** Khoảng cách (m) từ điểm sơ đồ tới lối đi gần nhất (bài kiểm tra). */
export const mapLaneDistance = (theme: Theme, p: MapPt) => Math.min(...lakeOf(theme).lanes.map((l) => polylineDistance(l.pts, l.closed, ...fromMap(theme, p))))
