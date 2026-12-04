import { createRng, type Rng } from '../sim/rng'
import type { SkylineTheme } from './crossSection'
import { FAR_SLOTS } from './crossSectionVisitors'

/**
 * Cảnh vật của mặt cắt 2D (trời, phông xa, bờ xa, cây, ô dù, quán, sen, lau, đá), vẽ theo kiểu low-poly phẳng cho
 * giống cảnh 3D của từng địa điểm: hồ dịch vụ cây tán tròn, ô dù, nhà ống, cột điện; bến sông lũy tre, dừa, mái
 * ngói, mái đình; hồ núi thông, vách đá, ba lớp núi. Hàm thuần, tất định theo địa điểm và khung: không đọc đồng hồ,
 * không đụng DOM, không có màu thật (chỉ tên màu `Paint`, ui/sceneryPalette.ts đổi ra màu theo giờ và thời tiết).
 *
 * Để mặt cắt vẫn nhẹ máy: mọi hình cùng màu, cùng lớp gộp vào một <path> (`Batch`), nên cả cảnh chỉ vài chục phần tử
 * dù có hàng trăm cái cây. Toạ độ là px của khung; chiều cao tính theo k (px trên đơn vị gốc của mặt cắt).
 */

export interface SceneryFrame {
  w: number
  h: number
  waterY: number
  bankX: number
  k: number
}

/** Tên màu của từng loại hình; ui/sceneryPalette.ts có bảng màu gốc (lấy từ cảnh 3D) cho mỗi tên. */
export type Paint =
  | 'range3' | 'range2' | 'range1' | 'hills2' | 'hills' | 'slope' | 'slopePine' | 'waterfall' | 'cloudBand'
  | 'houseA' | 'houseB' | 'houseC' | 'houseD' | 'houseE' | 'roofTin' | 'roofRed' | 'roofBlue' | 'tank' | 'balcony' | 'window'
  | 'tower' | 'pole' | 'wire'
  | 'villageWall' | 'villageRoof' | 'dinhWall' | 'dinhRoof' | 'banyan'
  | 'leafA' | 'leafB' | 'leafC' | 'leafD' | 'leafE' | 'trunk'
  | 'pineA' | 'pineB' | 'pineC' | 'pineD'
  | 'bamboo' | 'bambooNode' | 'bambooLeafA' | 'bambooLeafB' | 'palmTrunk' | 'palmLeaf'
  | 'crag' | 'rock'
  | 'ground' | 'bankFace' | 'grass' | 'bush'
  | 'umbrellaA' | 'umbrellaB' | 'umbrellaC' | 'umbrellaD' | 'umbrellaPole' | 'lantern'
  | 'tarp' | 'tarpEdge' | 'stallPole' | 'counter' | 'glass' | 'table' | 'stoolRed' | 'stoolBlue'
  | 'lily' | 'lotus' | 'reed'
  /** Sông Amazon: vòm rừng xa, tán cây rừng mưa, dây leo, nước lũ ngập chân bờ */
  | 'canopy' | 'jungleA' | 'jungleB' | 'jungleC' | 'vine' | 'floodWater'
  /** mặt sáng / mặt tối của khối low-poly: trắng / đen phủ mờ lên hình bên dưới */
  | 'hi' | 'lo'

/** Một nhóm hình cùng màu: một <path>. depth: khoảng cách (m, như cảnh 3D) để pha sương; stroke: nét thay vì tô. */
export interface Batch {
  layer: Layer
  paint: Paint
  depth: number
  d: string
  stroke?: number
  opacity?: number
}

/** Thứ tự lớp từ xa tới gần (parallax: núi, nhà xa → rặng cây bờ xa → đồ trên bờ → sát mặt nước). */
export const LAYERS = ['far', 'mid', 'town', 'back', 'line', 'front', 'bank', 'props', 'shore'] as const
export type Layer = (typeof LAYERS)[number]

/** Đèn (đèn lồng dưới ô dù, bóng đèn quán): đêm thì sáng. */
export interface Light {
  x: number
  y: number
  r: number
}

/** Biển tên quán (px): tấm bảng trên mái bạt; chữ (tên quán, theo ngôn ngữ) do CrossSectionScenery.tsx viết. */
export interface StallSign {
  x: number
  y: number
  w: number
  h: number
  /** cỡ chữ (px) */
  font: number
  /** khoảng cách (m) để pha sương như quán */
  depth: number
}

export interface Scenery {
  batches: Batch[]
  lights: Light[]
  sign: StallSign | null
  /** mặt đất bờ xa (px): gốc cây, chân người hàng xóm */
  groundY: number
}

/** Chỗ ngồi của hàng xóm ở bờ xa (dùng chung với thú ghé bờ xa, crossSectionVisitors.ts). */
export { FAR_SLOTS }

/** x (px) của chỗ ngồi thứ `slot` ở bờ xa (chỗ lạ thì giữa hồ). */
export const farSlotX = (f: SceneryFrame, slot: number) => f.bankX + (f.w - f.bankX) * (FAR_SLOTS[slot] ?? 0.5)

/** Độ cao mặt đất bờ xa so với mặt nước (đơn vị k). */
export const FAR_GROUND = 5

/** Ô dù (hồ dịch vụ) cắm lệch sang phải chỗ ngồi của hàng xóm chừng này đơn vị k: x = farSlotX + UMBRELLA_DX·k. */
export const UMBRELLA_DX = 9

/**
 * Quán nước ở bờ xa: tâm x (px). side: -1 trái, 1 phải. Quán đứng lùi sau hàng cây, ngay giữa hai ô dù liền nhau
 * (khung rộng thì lọt hẳn vào khoảng trống giữa hai ô; điện thoại dọc chật thì ô dù đứng trước quán). Bên phải thì
 * lấy khoảng giữa hai ô xa nhất mà chưa chui dưới khung phao cận cảnh sát mép phải; bên trái thì giữa hai ô đầu,
 * chừa khúc bờ sát mép cho thú ghé (crossSectionVisitors.ts farBankX).
 */
export function stallX(f: SceneryFrame, side: -1 | 1): number {
  const u = FAR_SLOTS.map((_, i) => farSlotX(f, i) + UMBRELLA_DX * f.k)
  const mids = u.slice(1).map((x, i) => (x + u[i]!) / 2)
  if (side < 0) return mids[0]!
  const limit = f.w - (f.w < f.h ? 105 : 160) - 30 * f.k
  return mids.filter((x) => x <= limit).at(-1) ?? mids[0]!
}

// ---------------------------------------------------------------- tiện ích vẽ

type Pt = readonly [number, number]
const n1 = (v: number) => (Math.round(v * 10) / 10).toString()
const poly = (pts: readonly Pt[]) => `M${pts.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}Z`
const line = (pts: readonly Pt[]) => `M${pts.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}`
const pick = <T>(rng: Rng, xs: readonly T[]) => xs[Math.floor(rng() * xs.length) % xs.length]!

/** Gom hình theo (lớp, màu, nét): mỗi khoá một Batch, giữ thứ tự thêm vào trong cùng lớp. */
class Painter {
  private map = new Map<string, Batch & { parts: string[] }>()
  add(layer: Layer, paint: Paint, depth: number, d: string, o: { stroke?: number; opacity?: number } = {}) {
    const key = `${layer}|${paint}|${depth}|${o.stroke ?? ''}|${o.opacity ?? ''}`
    let b = this.map.get(key)
    if (!b) this.map.set(key, (b = { layer, paint, depth, d: '', parts: [], ...o }))
    b.parts.push(d)
  }
  batches(): Batch[] {
    const all = [...this.map.values()].map(({ parts, ...b }) => ({ ...b, d: parts.join('') }))
    return LAYERS.flatMap((l) => all.filter((b) => b.layer === l))
  }
}

interface Ctx {
  f: SceneryFrame
  rng: Rng
  p: Painter
  lights: Light[]
  /** gốc cây bờ xa (px) */
  gy: number
  /** các khoảng x (px) phải để trống ở hàng cây trước (quán) */
  clear: [number, number][]
}

const free = (c: Ctx, x: number, r: number) => c.clear.every(([a, b]) => x + r < a || x - r > b)

/** Rải theo bề ngang: gọi plant(x) cách nhau gap ± jitter đơn vị k, từ hơi ngoài mép trái tới hơi ngoài mép phải. */
function along(c: Ctx, gap: number, jitter: number, plant: (x: number) => void) {
  const { f, rng } = c
  for (let x = -gap * f.k * rng(); x < f.w + gap * f.k; x += (gap + (rng() - 0.5) * 2 * jitter) * f.k) plant(x)
}

/** Đường đồi núi qua cả bề ngang: n đỉnh cao lo..hi (đơn vị k) trên y0; sharp: đỉnh nhọn (núi) hay tròn (đồi). */
function ridgePts(c: Ctx, y0: number, n: number, lo: number, hi: number, sharp: boolean): Pt[] {
  const { f, rng } = c
  const pts: Pt[] = [[-10, y0]]
  for (let i = 0; i <= n; i++) {
    const x = -10 + ((f.w + 20) * (i + (rng() - 0.5) * 0.5)) / n
    const v = lo + (hi - lo) * rng()
    if (sharp) {
      pts.push([x, y0 - v * f.k])
      if (i < n) pts.push([x + ((f.w + 20) / n) * (0.4 + rng() * 0.2), y0 - (lo * 0.5 + (v - lo) * 0.35 * rng()) * f.k])
    } else {
      pts.push([x - ((f.w + 20) / n) * 0.22, y0 - v * 0.82 * f.k], [x, y0 - v * f.k], [x + ((f.w + 20) / n) * 0.22, y0 - v * 0.86 * f.k])
    }
  }
  pts.push([f.w + 10, y0])
  return pts
}

/** Dải núi low-poly: thân một màu, mỗi đỉnh một mặt tối bên phải (nắng chiếu từ trái). */
function range(c: Ctx, layer: Layer, paint: Paint, depth: number, y0: number, n: number, lo: number, hi: number, sharp: boolean) {
  const pts = ridgePts(c, y0, n, lo, hi, sharp)
  c.p.add(layer, paint, depth, poly(pts))
  if (!sharp) return pts
  for (let i = 1; i + 1 < pts.length - 1; i += 2) {
    const peak = pts[i]!
    const valley = pts[i + 1]!
    const foot: Pt = [peak[0] + (valley[0] - peak[0]) * 0.3, y0 - (y0 - valley[1]) * 0.2]
    c.p.add(layer, 'lo', depth, poly([peak, valley, foot]), { opacity: 0.16 })
  }
  return pts
}

/** y của đường gấp khúc tại x (pts xếp theo x). */
function yOn(pts: readonly Pt[], x: number): number {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i]!
    const [bx, by] = pts[i + 1]!
    if (x >= ax && x <= bx) return bx === ax ? ay : ay + ((by - ay) * (x - ax)) / (bx - ax)
  }
  return pts.at(-1)![1]
}

// ---------------------------------------------------------------- cây

const LEAVES = ['leafA', 'leafB', 'leafC', 'leafD', 'leafE'] as const
const PINES = ['pineA', 'pineB', 'pineC', 'pineD'] as const

/**
 * Cây tán tròn low-poly (tree_default / tree_oak / tree_fat của Kenney): tán nhiều cạnh, mặt trái sáng, mặt phải tối,
 * thân gầy sẫm. h: cao cả cây (đơn vị k).
 */
function roundTree(c: Ctx, layer: Layer, depth: number, x: number, y: number, h: number, kind: number) {
  const { k } = c.f
  const leaf = pick(c.rng, LEAVES)
  const trunkH = h * (kind === 2 ? 0.22 : 0.3)
  const cw = h * (kind === 0 ? 0.42 : kind === 1 ? 0.6 : 0.7) * k
  const ch = (h - trunkH * 0.7) * k
  const top = y - h * k
  const base = top + ch
  const tw = Math.max(1, h * 0.05 * k)
  c.p.add(layer, 'trunk', depth, poly([[x - tw, y], [x - tw * 0.7, base - ch * 0.2], [x + tw * 0.7, base - ch * 0.2], [x + tw, y]]))
  const j = () => (c.rng() - 0.5) * 0.12
  // tán: bát giác dựng đứng, đỉnh hơi bằng (kiểu Kenney), lệch nhẹ cho khỏi giống hệt nhau
  const pts: Pt[] = [
    [x - cw * (0.3 + j()), base],
    [x - cw * (0.5 + j()), base - ch * 0.3],
    [x - cw * (0.46 + j()), base - ch * 0.68],
    [x - cw * (0.2 + j()), top],
    [x + cw * (0.18 + j()), top + ch * 0.02],
    [x + cw * (0.48 + j()), base - ch * 0.66],
    [x + cw * (0.5 + j()), base - ch * 0.28],
    [x + cw * (0.28 + j()), base],
  ]
  c.p.add(layer, leaf, depth, poly(pts))
  const mid: Pt = [x + cw * 0.05, base - ch * 0.45]
  c.p.add(layer, 'hi', depth, poly([pts[2]!, pts[3]!, pts[4]!, mid]), { opacity: 0.14 })
  c.p.add(layer, 'lo', depth, poly([mid, pts[5]!, pts[6]!, pts[7]!, [x - cw * 0.05, base]]), { opacity: 0.18 })
}

/** Thông nhiều tầng (tree_pineTallA) hay thông tròn hai tầng (tree_pineRoundA): mỗi tầng một tam giác, nửa phải tối. */
function pine(c: Ctx, layer: Layer, depth: number, x: number, y: number, h: number, round: boolean) {
  const { k } = c.f
  const g = pick(c.rng, PINES)
  const tw = Math.max(0.8, h * 0.035 * k)
  c.p.add(layer, 'trunk', depth, poly([[x - tw, y], [x - tw * 0.6, y - h * 0.5 * k], [x + tw * 0.6, y - h * 0.5 * k], [x + tw, y]]))
  const tiers = round ? 2 : 4
  const bottom = y - h * (round ? 0.16 : 0.22) * k
  const span = (y - h * k - bottom) / tiers
  for (let i = 0; i < tiers; i++) {
    const b = bottom + span * i * 0.85
    const t = b + span * (round ? 1.6 : 1.45)
    const r = h * k * (round ? 0.3 : 0.24) * (1 - (i / tiers) * 0.55)
    const tip: Pt = [x, Math.max(t, y - h * k)]
    c.p.add(layer, g, depth, poly([[x - r, b], tip, [x + r, b]]))
    c.p.add(layer, 'lo', depth, poly([tip, [x + r, b], [x, b]]), { opacity: 0.2 })
  }
}

/** Khóm tre (crops_bambooStageB): mấy thân thẳng có đốt, nghiêng xoè nhẹ, lá dài so le gần ngọn. */
function bamboo(c: Ctx, layer: Layer, depth: number, x: number, y: number, h: number) {
  const { k } = c.f
  const { rng } = c
  const n = 4 + Math.floor(rng() * 3)
  const sw = Math.max(1, 2 * k)
  for (let i = 0; i < n; i++) {
    const bx = x + (i - (n - 1) / 2) * 4.2 * k + (rng() - 0.5) * 2 * k
    const hh = h * (0.7 + rng() * 0.3) * k
    const lean = (i - (n - 1) / 2) * 2.2 * k + (rng() - 0.5) * 3 * k
    const tx = bx + lean
    c.p.add(layer, 'bamboo', depth, poly([[bx - sw, y], [tx - sw * 0.7, y - hh], [tx + sw * 0.7, y - hh], [bx + sw, y]]))
    // đốt tre: vạch ngang sẫm mỗi chừng 9 đơn vị
    const nodes: string[] = []
    for (let s = 9 * k; s < hh - 3 * k; s += 9 * k) {
      const u = s / hh
      const cx = bx + lean * u
      nodes.push(line([[cx - sw, y - s], [cx + sw, y - s]]))
    }
    if (nodes.length) c.p.add(layer, 'bambooNode', depth, nodes.join(''), { stroke: Math.max(0.6, 0.7 * k) })
    // lá: vài lá thon chìa ra hai bên phần trên thân
    const leaves = 2 + Math.floor(rng() * 3)
    for (let j = 0; j < leaves; j++) {
      const u = 0.55 + rng() * 0.42
      const lx = bx + lean * u
      const ly = y - hh * u
      const dir = rng() < 0.5 ? -1 : 1
      const len = (7 + rng() * 6) * k
      const droop = (1 + rng() * 4) * k
      c.p.add(layer, rng() < 0.5 ? 'bambooLeafA' : 'bambooLeafB', depth, poly([[lx, ly], [lx + dir * len * 0.5, ly - 1.4 * k], [lx + dir * len, ly + droop], [lx + dir * len * 0.45, ly + 1.2 * k]]))
    }
  }
}

/** Cây dừa (tree_palmTall thẳng, tree_palmBend cong): thân cong thon, ngọn là tàu lá rủ. */
function palm(c: Ctx, layer: Layer, depth: number, x: number, y: number, h: number, bend: number) {
  const { k } = c.f
  const { rng } = c
  const H = h * k
  const segs = 6
  const left: Pt[] = []
  const right: Pt[] = []
  const at = (u: number): Pt => [x + bend * H * 0.35 * u * u, y - H * u]
  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    const [cx, cy] = at(u)
    const w = (2.2 - 1 * u) * k
    left.push([cx - w, cy])
    right.unshift([cx + w, cy])
  }
  c.p.add(layer, 'palmTrunk', depth, poly([...left, ...right]))
  c.p.add(layer, 'lo', depth, poly([...left.map(([px, py]) => [px + 2 * k, py] as Pt), ...right]), { opacity: 0.18 })
  const [cx, cy] = at(1)
  const fronds = 6
  for (let i = 0; i < fronds; i++) {
    const a = -Math.PI + (i / (fronds - 1)) * Math.PI + (rng() - 0.5) * 0.3
    const len = (20 + rng() * 8) * k
    const ex = cx + Math.cos(a) * len
    const ey = cy + Math.sin(a) * len * 0.35 + len * 0.45 * (1 - Math.abs(Math.sin(a)) * 0.6)
    const mx = cx + Math.cos(a) * len * 0.5
    const my = cy + Math.sin(a) * len * 0.5 - 3 * k
    c.p.add(layer, 'palmLeaf', depth, poly([[cx, cy - 1.5 * k], [mx, my - 2.2 * k], [ex, ey], [mx, my + 2 * k], [cx, cy + 1.5 * k]]))
  }
}

/** Vách đá cao (rock_tallA kéo dài): khối nhiều cạnh đỉnh bằng, mặt trái sáng, mặt phải tối. */
function crag(c: Ctx, layer: Layer, depth: number, x: number, y: number, h: number, w: number) {
  const { k } = c.f
  const j = () => (c.rng() - 0.5) * 0.16
  const W = w * k
  const H = h * k
  const pts: Pt[] = [
    [x - W * 0.5, y],
    [x - W * (0.44 + j()), y - H * 0.55],
    [x - W * (0.3 + j()), y - H * (0.96 + j() * 0.3)],
    [x + W * (0.12 + j()), y - H],
    [x + W * (0.34 + j()), y - H * (0.8 + j() * 0.3)],
    [x + W * 0.5, y - H * 0.35],
    [x + W * 0.52, y],
  ]
  c.p.add(layer, 'crag', depth, poly(pts))
  c.p.add(layer, 'hi', depth, poly([pts[0]!, pts[1]!, pts[2]!, [x - W * 0.08, y - H * 0.7], [x - W * 0.16, y]]), { opacity: 0.1 })
  c.p.add(layer, 'lo', depth, poly([pts[3]!, pts[4]!, pts[5]!, pts[6]!, [x + W * 0.12, y], [x + W * 0.04, y - H * 0.6]]), { opacity: 0.22 })
}

/** Đá nhỏ ven bờ (rock_smallA): nửa trên bờ nửa dưới nước. */
function rock(c: Ctx, layer: Layer, depth: number, x: number, y: number, s: number) {
  const { k } = c.f
  const S = s * k
  const pts: Pt[] = [[x - S, y + S * 0.2], [x - S * 0.7, y - S * 0.45], [x - S * 0.1, y - S * 0.7], [x + S * 0.6, y - S * 0.5], [x + S, y + S * 0.2]]
  c.p.add(layer, 'rock', depth, poly(pts))
  c.p.add(layer, 'lo', depth, poly([pts[2]!, pts[3]!, pts[4]!, [x + S * 0.1, y + S * 0.2]]), { opacity: 0.2 })
}

/** Bụi thấp (plant_bush) và túm cỏ nhọn (grass) trên bờ xa. */
function bush(c: Ctx, x: number, y: number, s: number) {
  const { k } = c.f
  const S = s * k
  c.p.add('bank', 'bush', 30, poly([[x - S, y], [x - S * 0.8, y - S * 0.6], [x - S * 0.3, y - S * 0.9], [x + S * 0.3, y - S * 0.85], [x + S * 0.85, y - S * 0.5], [x + S, y]]))
}
function tuft(c: Ctx, x: number, y: number, s: number) {
  const { k } = c.f
  const S = s * k
  c.p.add('bank', 'grass', 30, poly([[x - S * 0.6, y], [x - S * 0.5, y - S * 0.8], [x - S * 0.2, y - S * 0.2], [x, y - S], [x + S * 0.2, y - S * 0.2], [x + S * 0.55, y - S * 0.75], [x + S * 0.6, y]]))
}

// ---------------------------------------------------------------- nhà, đồ trên bờ

const WALLS = ['houseA', 'houseB', 'houseC', 'houseD', 'houseE'] as const

/** Nhà ống: thân hẹp cao 2–4 tầng, mái tôn / mái ngói / sân thượng có bồn inox, ban công sẫm, cửa sổ (đêm sáng đèn). */
function tubeHouse(c: Ctx, depth: number, x: number, y: number) {
  const { k } = c.f
  const { rng } = c
  const w = (11 + rng() * 7) * k
  const floors = 2 + Math.floor(rng() * 3)
  const fh = 13 * k
  const top = y - floors * fh
  c.p.add('town', pick(rng, WALLS), depth, poly([[x, y], [x, top], [x + w, top], [x + w, y]]))
  c.p.add('town', 'lo', depth, poly([[x + w * 0.82, y], [x + w * 0.82, top], [x + w, top], [x + w, y]]), { opacity: 0.14 })
  const r = rng()
  if (r < 0.4) c.p.add('town', rng() < 0.5 ? 'roofTin' : 'roofBlue', depth, poly([[x - 1 * k, top], [x + w / 2, top - 5 * k], [x + w + 1 * k, top]]))
  else if (r < 0.7) c.p.add('town', 'roofRed', depth, poly([[x - 0.8 * k, top], [x + w * 0.25, top - 4 * k], [x + w * 0.75, top - 4 * k], [x + w + 0.8 * k, top]]))
  else c.p.add('town', 'tank', depth, poly([[x + w * 0.55, top], [x + w * 0.55, top - 4 * k], [x + w * 0.85, top - 4 * k], [x + w * 0.85, top]]))
  c.p.add('town', 'balcony', depth, poly([[x + w * 0.08, top + fh * 0.55], [x + w * 0.08, top + fh * 0.85], [x + w * 0.92, top + fh * 0.85], [x + w * 0.92, top + fh * 0.55]]))
  const wins: string[] = []
  for (let i = 1; i < floors; i++) {
    const wy = top + fh * i + fh * 0.25
    wins.push(poly([[x + w * 0.22, wy], [x + w * 0.22, wy + fh * 0.4], [x + w * 0.44, wy + fh * 0.4], [x + w * 0.44, wy]]))
    if (rng() < 0.6) wins.push(poly([[x + w * 0.58, wy], [x + w * 0.58, wy + fh * 0.4], [x + w * 0.78, wy + fh * 0.4], [x + w * 0.78, wy]]))
  }
  if (wins.length) c.p.add('town', 'window', depth, wins.join(''))
  return w
}

/** Nhà làng: tường vôi thấp, mái ngói đỏ hai mái chìa rộng. */
function villageHouse(c: Ctx, depth: number, x: number, y: number) {
  const { k } = c.f
  const w = (16 + c.rng() * 6) * k
  const h = (7 + c.rng() * 2) * k
  c.p.add('town', 'villageWall', depth, poly([[x, y], [x, y - h], [x + w, y - h], [x + w, y]]))
  c.p.add('town', 'window', depth, poly([[x + w * 0.42, y], [x + w * 0.42, y - h * 0.6], [x + w * 0.58, y - h * 0.6], [x + w * 0.58, y]]))
  c.p.add('town', 'villageRoof', depth, poly([[x - 2.5 * k, y - h + 1 * k], [x + w * 0.2, y - h - 7 * k], [x + w * 0.8, y - h - 7 * k], [x + w + 2.5 * k, y - h + 1 * k]]))
  c.p.add('town', 'lo', depth, poly([[x + w * 0.5, y - h - 7 * k], [x + w * 0.8, y - h - 7 * k], [x + w + 2.5 * k, y - h + 1 * k], [x + w * 0.5, y - h + 1 * k]]), { opacity: 0.15 })
  return w
}

/** Mái đình hai tầng, đầu đao cong vểnh; cây đa bên cạnh. */
function dinh(c: Ctx, depth: number, x: number, y: number) {
  const { k } = c.f
  const W = 40 * k
  c.p.add('town', 'dinhWall', depth, poly([[x - W * 0.38, y], [x - W * 0.38, y - 10 * k], [x + W * 0.38, y - 10 * k], [x + W * 0.38, y]]))
  const roof = (cy: number, half: number, hh: number) =>
    poly([[x - half - 3 * k, cy - 3 * k], [x - half, cy], [x - half * 0.55, cy - hh], [x + half * 0.55, cy - hh], [x + half, cy], [x + half + 3 * k, cy - 3 * k], [x + half * 0.7, cy + 1 * k], [x - half * 0.7, cy + 1 * k]])
  c.p.add('town', 'dinhRoof', depth, roof(y - 10 * k, W * 0.5, 7 * k))
  c.p.add('town', 'dinhWall', depth, poly([[x - W * 0.18, y - 17 * k], [x - W * 0.18, y - 21 * k], [x + W * 0.18, y - 21 * k], [x + W * 0.18, y - 17 * k]]))
  c.p.add('town', 'dinhRoof', depth, roof(y - 21 * k, W * 0.32, 6 * k))
  roundTree(c, 'town', depth, x + W * 0.75, y, 34, 2)
}

/** Ô dù cắm ở bờ xa (hồ dịch vụ): cán mảnh, tán nón dẹt, đèn lồng đỏ treo mép tán (đêm sáng). */
function umbrella(c: Ctx, x: number, y: number, i: number) {
  const { k } = c.f
  const paint = (['umbrellaA', 'umbrellaB', 'umbrellaC', 'umbrellaD'] as const)[i % 4]!
  const r = 19 * k
  const rim = y - 31 * k
  const apex = y - 40 * k
  c.p.add('props', 'umbrellaPole', 30, line([[x, y], [x, apex]]), { stroke: Math.max(0.8, 0.9 * k) })
  c.p.add('props', paint, 30, poly([[x - r, rim], [x, apex], [x + r, rim], [x + r * 0.5, rim + 1.2 * k], [x, rim + 0.4 * k], [x - r * 0.5, rim + 1.2 * k]]))
  c.p.add('props', 'hi', 30, poly([[x - r, rim], [x, apex], [x - r * 0.1, rim + 0.6 * k]]), { opacity: 0.14 })
  c.p.add('props', 'lo', 30, poly([[x, apex], [x + r, rim], [x + r * 0.15, rim + 0.6 * k]]), { opacity: 0.16 })
  const lx = x + r * 0.62
  const ly = rim + 4 * k
  c.p.add('props', 'umbrellaPole', 30, line([[lx, rim + 0.8 * k], [lx, ly - 1.5 * k]]), { stroke: Math.max(0.5, 0.4 * k) })
  c.p.add('props', 'lantern', 30, poly([[lx - 1.6 * k, ly], [lx, ly - 1.8 * k], [lx + 1.6 * k, ly], [lx, ly + 1.8 * k]]))
  c.lights.push({ x: lx, y: ly, r: 1.8 * k })
}

/** Quán lùi ra sau hàng cây bờ xa (lớp 'back', sương dày hơn hàng cây trước, mỏng hơn rặng cây sau): nhỏ hơn đồ trên bờ chừng này. */
export const STALL_SCALE = 0.8
const STALL_DEPTH = 38

/**
 * Quán nước: mái bạt bốn cột (diềm rủ), tủ kính bánh mì làm quầy, bàn thấp, ghế nhựa đỏ xanh, bóng đèn dưới mái,
 * biển tên trên mái. Đứng sau hàng cây bờ xa (hàng cây trước chừa khoảng trống cho thấy quán), giữa hai ô dù cắm ở
 * mép bờ (stallX), nên không lẫn với ô dù.
 */
function stall(c: Ctx, x: number, y: number): StallSign {
  const k = c.f.k * STALL_SCALE
  const W = 30 * k
  const front = y - 36 * k
  const back = y - 43 * k
  const sw = Math.max(0.8, 1 * k)
  c.p.add('back', 'stallPole', STALL_DEPTH, line([[x - W * 0.94, y], [x - W * 0.94, front]]) + line([[x + W * 0.94, y], [x + W * 0.94, front]]) + line([[x - W * 0.7, y - 2 * k], [x - W * 0.7, back]]) + line([[x + W * 0.7, y - 2 * k], [x + W * 0.7, back]]), { stroke: sw })
  c.p.add('back', 'tarp', STALL_DEPTH, poly([[x - W, front], [x - W * 0.78, back], [x + W * 0.78, back], [x + W, front]]))
  c.p.add('back', 'tarpEdge', STALL_DEPTH, poly([[x - W, front], [x + W, front], [x + W, front + 3.5 * k], [x - W, front + 3.5 * k]]))
  c.p.add('back', 'counter', STALL_DEPTH, poly([[x - W * 0.8, y], [x - W * 0.8, y - 8 * k], [x - W * 0.2, y - 8 * k], [x - W * 0.2, y]]))
  c.p.add('back', 'glass', STALL_DEPTH, poly([[x - W * 0.78, y - 8 * k], [x - W * 0.78, y - 14 * k], [x - W * 0.22, y - 14 * k], [x - W * 0.22, y - 8 * k]]))
  c.p.add('back', 'table', STALL_DEPTH, poly([[x + W * 0.05, y - 7 * k], [x + W * 0.05, y - 8.4 * k], [x + W * 0.6, y - 8.4 * k], [x + W * 0.6, y - 7 * k]]) + line([[x + W * 0.12, y], [x + W * 0.12, y - 7 * k]]) + line([[x + W * 0.53, y], [x + W * 0.53, y - 7 * k]]))
  const stool = (sx: number) => poly([[sx - 2.6 * k, y], [sx - 1.8 * k, y - 5 * k], [sx + 1.8 * k, y - 5 * k], [sx + 2.6 * k, y]])
  c.p.add('back', 'stoolRed', STALL_DEPTH, stool(x - W * 0.05) + stool(x + W * 0.86) + poly([[x + W * 0.86 - 2.6 * k, y - 5.5 * k], [x + W * 0.86 - 1.8 * k, y - 10 * k], [x + W * 0.86 + 1.8 * k, y - 10 * k], [x + W * 0.86 + 2.6 * k, y - 5.5 * k]]))
  c.p.add('back', 'stoolBlue', STALL_DEPTH, stool(x + W * 0.72))
  c.p.add('back', 'lantern', STALL_DEPTH, poly([[x - 1.4 * k, front + 5 * k], [x, front + 3.6 * k], [x + 1.4 * k, front + 5 * k], [x, front + 6.4 * k]]))
  c.lights.push({ x, y: front + 5 * k, r: 1.6 * k })
  // biển tên: tấm bảng dựng trên mái bạt, hai chân cắm vào mái
  const sh = 11 * k
  const sy = back - 5 * k - sh
  c.p.add('back', 'stallPole', STALL_DEPTH, line([[x - W * 0.55, back + 1 * k], [x - W * 0.55, sy + sh]]) + line([[x + W * 0.55, back + 1 * k], [x + W * 0.55, sy + sh]]), { stroke: sw })
  return { x, y: sy, w: W * 2.1, h: sh, font: sh * 0.68, depth: STALL_DEPTH }
}

/** Sen súng trên mặt nước: lá dẹt nằm sát mặt (sóng che bớt, nên lá nhấp nhô), vài bông hồng nhọn. */
function lilies(c: Ctx, x0: number, x1: number, n: number, flowers: boolean) {
  const { f, rng } = c
  const { k, waterY } = f
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * ((i + rng() * 0.8) / n)
    const s = (4 + rng() * 4) * k
    const y = waterY - 1.6 * k
    c.p.add('shore', 'lily', 28, poly([[x - s, y + 1 * k], [x - s * 0.6, y], [x + s * 0.6, y], [x + s, y + 1 * k], [x + s * 0.7, y + 4 * k], [x - s * 0.7, y + 4 * k]]))
    if (flowers && i % 2 === 0) {
      const fy = y - 0.2 * k
      c.p.add('shore', 'lotus', 28, poly([[x - 2.2 * k, fy], [x - 1.6 * k, fy - 2.6 * k], [x - 0.6 * k, fy - 1.2 * k], [x, fy - 3.6 * k], [x + 0.6 * k, fy - 1.2 * k], [x + 1.6 * k, fy - 2.6 * k], [x + 2.2 * k, fy]]))
    }
  }
}

/** Lau sậy mọc sát mép nước: cọng cong mảnh (nét), chân chìm dưới nước. */
function reeds(c: Ctx, x0: number, x1: number, n: number) {
  const { f, rng } = c
  const { k, waterY } = f
  const blades: string[] = []
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * rng()
    const h = (14 + rng() * 16) * k
    const lean = (rng() - 0.75) * 8 * k
    blades.push(`M${n1(x)} ${n1(waterY + 3 * k)}Q${n1(x + lean * 0.2)} ${n1(waterY - h * 0.6)} ${n1(x + lean)} ${n1(waterY - h)}`)
  }
  c.p.add('shore', 'reed', 20, blades.join(''), { stroke: Math.max(0.8, 1.1 * k) })
}

/** Dây điện võng qua các cột (hồ dịch vụ): cột xám mảnh, hai dây. */
function powerLine(c: Ctx, y: number, gap: number, h: number) {
  const { f } = c
  const { k } = f
  const tops: Pt[] = []
  const poles: string[] = []
  for (let x = -gap * 0.3 * k; x < f.w + gap * k; x += gap * k) {
    poles.push(line([[x, y], [x, y - h * k]]), line([[x - 4 * k, y - (h - 3) * k], [x + 4 * k, y - (h - 3) * k]]))
    tops.push([x, y - (h - 3) * k])
  }
  c.p.add('line', 'pole', 50, poles.join(''), { stroke: Math.max(0.8, 1.1 * k) })
  const wires: string[] = []
  for (let i = 0; i + 1 < tops.length; i++) {
    const [ax, ay] = tops[i]!
    const [bx, by] = tops[i + 1]!
    for (const dx of [-3.5, 3.5]) wires.push(`M${n1(ax + dx * k)} ${n1(ay)}Q${n1((ax + bx) / 2)} ${n1(ay + 9 * k)} ${n1(bx + dx * k)} ${n1(by)}`)
  }
  c.p.add('line', 'wire', 50, wires.join(''), { stroke: Math.max(0.5, 0.45 * k) })
}

// ---------------------------------------------------------------- từng địa điểm

function feePond(c: Ctx) {
  const { f, rng, gy } = c
  const { k } = f
  // đồi thấp trong sương, dãy nhà ống, tháp nước
  range(c, 'far', 'hills2', 260, gy - 2 * k, 5, 34, 58, false)
  range(c, 'mid', 'hills', 150, gy - 1 * k, 7, 18, 34, false)
  let x = -10 * k
  while (x < f.w) {
    const w = tubeHouse(c, 85, x, gy - 1 * k)
    x += w + (rng() < 0.3 ? (6 + rng() * 14) * k : 0.5 * k)
  }
  const tx = f.w * 0.36
  c.p.add('town', 'tower', 85, poly([[tx - 1.6 * k, gy], [tx - 1.6 * k, gy - 78 * k], [tx + 1.6 * k, gy - 78 * k], [tx + 1.6 * k, gy]]))
  c.p.add('town', 'tower', 85, poly([[tx - 10 * k, gy - 76 * k], [tx - 10 * k, gy - 92 * k], [tx + 10 * k, gy - 92 * k], [tx + 10 * k, gy - 76 * k]]))
  c.p.add('town', 'roofTin', 85, poly([[tx - 12 * k, gy - 92 * k], [tx, gy - 98 * k], [tx + 12 * k, gy - 92 * k]]))
  // hai rặng cây tán tròn: rặng sau nhạt trong sương, rặng trước sẫm; cột điện chạy giữa hai rặng
  along(c, 24, 7, (x) => roundTree(c, 'back', 50, x, gy - 1 * k, 34 + rng() * 22, Math.floor(rng() * 3)))
  powerLine(c, gy, 130, 66)
  along(c, 32, 9, (x) => {
    const h = 58 + rng() * 36
    if (free(c, x, h * 0.35 * k)) roundTree(c, 'front', 34, x, gy, h, Math.floor(rng() * 3))
  })
}

function river(c: Ctx) {
  const { f, rng, gy } = c
  const { k } = f
  range(c, 'far', 'hills2', 260, gy - 2 * k, 4, 30, 52, false)
  range(c, 'mid', 'hills', 150, gy - 1 * k, 6, 20, 40, false)
  // làng: mái ngói đỏ lấp ló sau lũy tre, mái đình ở phía trái
  const dx = f.w * 0.3
  let x = -6 * k
  while (x < f.w) {
    if (Math.abs(x - dx) < 40 * k) x = dx + 46 * k
    const w = villageHouse(c, 90, x, gy - 1 * k)
    x += w + (8 + rng() * 26) * k
  }
  dinh(c, 90, dx, gy - 1 * k)
  // lũy tre xa (nhạt), rồi bờ xa: tre là chính, xen dừa thẳng và dừa cong
  along(c, 34, 10, (x) => bamboo(c, 'back', 55, x, gy - 1 * k, 30 + rng() * 18))
  let i = 0
  along(c, 26, 8, (x) => {
    const h = 60 + rng() * 32
    if (!free(c, x, 14 * k)) return
    if (i++ % 4 === 2) palm(c, 'front', 34, x, gy, h * 1.05, rng() < 0.5 ? 0 : rng() < 0.5 ? -0.5 : 0.6)
    else bamboo(c, 'front', 34, x, gy, h)
  })
  // lau sát mép bờ bên này, trước lá sen của ếch (crossSectionVisitors.ts lilyPad2d: mép bờ + 22k); sen ở xa bên phải
  reeds(c, f.bankX + 1 * k, f.bankX + 5 * k, 6)
  lilies(c, f.bankX + (f.w - f.bankX) * 0.88, f.w, 3, true)
}

function mountain(c: Ctx) {
  const { f, rng, gy } = c
  const { k } = f
  // ba lớp núi xa nhạt dần vào sương, mây vắt ngang lớp giữa
  range(c, 'far', 'range3', 200, gy - 4 * k, 6, 120, 175, true)
  const r2 = range(c, 'far', 'range2', 150, gy - 3 * k, 8, 85, 135, true)
  const band = f.w * 0.55
  const by = yOn(r2, band) + 30 * k
  c.p.add('far', 'cloudBand', 150, poly([[band - f.w * 0.3, by], [band - f.w * 0.18, by - 5 * k], [band + f.w * 0.2, by - 6 * k], [band + f.w * 0.34, by - 1 * k], [band + f.w * 0.15, by + 3 * k], [band - f.w * 0.2, by + 3 * k]]), { opacity: 0.55 })
  range(c, 'mid', 'range1', 110, gy - 2 * k, 10, 58, 98, true)
  // sườn thông ngay sau rừng: dải đồi phủ thông nhỏ, thác nước trắng bên trái
  const slope = ridgePts(c, gy - 1 * k, 9, 30, 56, false)
  c.p.add('town', 'slope', 80, poly(slope))
  const tiny: string[] = []
  for (let x = 0; x < f.w; x += (5 + rng() * 5) * k) {
    const top = yOn(slope, x)
    const y = top + (4 + rng() * Math.max(4, (gy - top) / k - 6)) * k
    const h = (6 + rng() * 5) * k
    tiny.push(poly([[x - h * 0.3, y], [x, y - h], [x + h * 0.3, y]]))
  }
  c.p.add('town', 'slopePine', 80, tiny.join(''))
  const wx = f.w * 0.14
  const wt = yOn(slope, wx) + 4 * k
  c.p.add('town', 'waterfall', 80, poly([[wx - 1.6 * k, wt], [wx + 1.6 * k, wt], [wx + 2.6 * k, gy - 1 * k], [wx - 2.4 * k, gy - 1 * k]]), { opacity: 0.9 })
  // vách đá cao sau hàng thông (như các mỏm rock_tallA của cảnh 3D), rồi hàng thông bờ xa
  along(c, 58, 16, (x) => crag(c, 'back', 40, x, gy, 45 + rng() * 55, 26 + rng() * 22))
  along(c, 22, 8, (x) => {
    const h = 50 + rng() * 38
    if (rng() < 0.75 && free(c, x, 10 * k)) pine(c, 'front', 34, x, gy, h, rng() < 0.3)
  })
  // đá lởm chởm sát mép bờ xa, chừa chỗ ngồi của hàng xóm
  for (let i = 0; i < 6; i++) {
    const u = 0.08 + rng() * 0.86
    if (FAR_SLOTS.some((s) => Math.abs(s - u) < 0.05)) continue
    rock(c, 'shore', 30, f.bankX + (f.w - f.bankX) * u, f.waterY - 0.5 * k, 4 + rng() * 4)
  }
  lilies(c, f.bankX + (f.w - f.bankX) * 0.9, f.w, 2, false)
}

/**
 * Cây rừng mưa: thân thẳng cao (bạnh rễ ở gốc), tán rộng dẹt hai tầng, vài sợi dây leo rủ từ tán xuống.
 */
function jungleTree(c: Ctx, layer: Layer, depth: number, x: number, y: number, h: number) {
  const { k } = c.f
  const { rng } = c
  const H = h * k
  const tw = Math.max(1, h * 0.035 * k)
  const top = y - H
  // thân và bạnh rễ
  c.p.add(layer, 'trunk', depth, poly([[x - tw * 2.4, y], [x - tw, y - H * 0.12], [x - tw * 0.7, top + H * 0.2], [x + tw * 0.7, top + H * 0.2], [x + tw, y - H * 0.12], [x + tw * 2.4, y]]))
  const leaf = pick(rng, ['jungleA', 'jungleB', 'jungleC'] as const)
  const cw = h * (0.5 + rng() * 0.25) * k
  const ch = H * 0.22
  const crown = (cx: number, cy: number, w: number, hh: number, paint: Paint) => {
    const pts: Pt[] = [[cx - w, cy], [cx - w * 0.8, cy - hh * 0.6], [cx - w * 0.35, cy - hh], [cx + w * 0.3, cy - hh * 0.95], [cx + w * 0.85, cy - hh * 0.55], [cx + w, cy]]
    c.p.add(layer, paint, depth, poly(pts))
    c.p.add(layer, 'lo', depth, poly([[cx - w, cy], [cx + w, cy], [cx + w * 0.7, cy + hh * 0.25], [cx - w * 0.7, cy + hh * 0.25]]), { opacity: 0.2 })
    c.p.add(layer, 'hi', depth, poly([pts[1]!, pts[2]!, pts[3]!, [cx, cy - hh * 0.5]]), { opacity: 0.12 })
  }
  crown(x, top + H * 0.32, cw * 0.75, ch * 0.8, leaf)
  crown(x + (rng() - 0.5) * cw * 0.3, top + ch, cw, ch, leaf)
  // dây leo rủ
  const vines: string[] = []
  for (let i = 0; i < 3; i++) {
    const vx = x + (rng() - 0.5) * cw * 1.6
    const vy = top + ch + H * 0.05
    const len = H * (0.25 + rng() * 0.35)
    vines.push(`M${n1(vx)} ${n1(vy)}Q${n1(vx + (rng() - 0.5) * 6 * k)} ${n1(vy + len * 0.5)} ${n1(vx + (rng() - 0.5) * 3 * k)} ${n1(vy + len)}`)
  }
  c.p.add(layer, 'vine', depth, vines.join(''), { stroke: Math.max(0.6, 0.8 * k) })
}

/**
 * Sông Amazon: vòm rừng mưa xa nhạt trong hơi nước, rặng cây rừng mưa kín bờ bên kia (tán rộng, dây leo rủ), cọ lá to
 * và bụi rậm dưới tán; không nhà, không quán, không ô dù, không sen.
 */
function amazon(c: Ctx) {
  const { rng, gy } = c
  // vòm rừng xa: hai lớp gợn tròn thấp
  range(c, 'far', 'canopy', 200, gy - 2 * c.f.k, 9, 26, 40, false)
  range(c, 'mid', 'jungleA', 120, gy - 1 * c.f.k, 12, 30, 48, false)
  // lớp cây sau (nhạt hơn), rồi cây rừng mưa bờ bên kia, xen cọ
  along(c, 30, 10, (x) => jungleTree(c, 'back', 50, x, gy - 1 * c.f.k, 60 + rng() * 30))
  let i = 0
  along(c, 26, 9, (x) => {
    if (!free(c, x, 14 * c.f.k)) return
    if (i++ % 4 === 1) palm(c, 'front', 34, x, gy, 44 + rng() * 18, rng() < 0.5 ? -0.4 : 0.4)
    else jungleTree(c, 'front', 34, x, gy, 70 + rng() * 40)
  })
}

/** Moong đá (Hồ Vực Rồng): vách đá xám dựng đứng kín bờ xa, núi thấp sau vách, vài cây thông bám ghềnh. */
function quarry(c: Ctx) {
  const { f, rng, gy } = c
  const { k } = f
  range(c, 'far', 'range3', 200, gy - 4 * k, 6, 70, 110, true)
  range(c, 'mid', 'range1', 110, gy - 2 * k, 9, 40, 70, true)
  // vách moong: hai lớp mỏm đá cao chen nhau, lớp sau cao hơn
  along(c, 40, 10, (x) => crag(c, 'back', 40, x, gy, 70 + rng() * 50, 30 + rng() * 22))
  along(c, 30, 10, (x) => {
    if (free(c, x, 12 * k)) crag(c, 'front', 34, x, gy, 38 + rng() * 34, 22 + rng() * 18)
  })
  along(c, 70, 20, (x) => {
    if (rng() < 0.5 && free(c, x, 10 * k)) pine(c, 'front', 34, x, gy, 36 + rng() * 26, rng() < 0.5)
  })
  for (let i = 0; i < 9; i++) {
    const u = 0.06 + rng() * 0.9
    if (FAR_SLOTS.some((s) => Math.abs(s - u) < 0.05)) continue
    rock(c, 'shore', 30, f.bankX + (f.w - f.bankX) * u, f.waterY - 0.5 * k, 4 + rng() * 5)
  }
}

/**
 * Cảnh vật của một địa điểm trong khung `f`. stallSide: bên có quán nước (null: không có quán).
 * Tất định: cùng địa điểm, cùng khung thì cùng cảnh.
 */
export function crossSectionScenery(theme: SkylineTheme, f: SceneryFrame, stallSide: -1 | 1 | null, flood = false): Scenery {
  const rng = createRng(theme.length * 7717 + 29 + (theme === 'lotus' ? 3 : 0))
  const gy = f.waterY - FAR_GROUND * f.k
  const sx = stallSide ? stallX(f, stallSide) : null
  const c: Ctx = { f, rng, p: new Painter(), lights: [], gy, clear: sx === null ? [] : [[sx - 34 * f.k, sx + 34 * f.k]] }
  if (theme === 'fee_pond' || theme === 'lotus') feePond(c)
  else if (theme === 'river') river(c)
  else if (theme === 'quarry') quarry(c)
  else if (theme === 'amazon') amazon(c)
  else mountain(c)
  // mặt đất bờ xa, mép bờ sẫm sát nước, bụi và cỏ lưa thưa
  const { k } = f
  c.p.add('bank', 'ground', 30, poly([[-5, f.waterY + 2 * k], [-5, gy], [f.w + 5, gy], [f.w + 5, f.waterY + 2 * k]]))
  c.p.add('bank', 'bankFace', 30, poly([[-5, f.waterY + 2 * k], [-5, f.waterY - 1.6 * k], [f.w + 5, f.waterY - 1.2 * k], [f.w + 5, f.waterY + 2 * k]]))
  along(c, theme === 'mountain' || theme === 'quarry' ? 90 : theme === 'amazon' ? 22 : 60, theme === 'amazon' ? 8 : 20, (x) => bush(c, x, gy + 0.5 * k, theme === 'amazon' ? 7 + rng() * 6 : 5 + rng() * 4))
  along(c, 34, 12, (x) => tuft(c, x, gy + 0.5 * k, 4 + rng() * 3))
  if (theme === 'fee_pond' || theme === 'lotus') {
    // ô dù trên mọi chỗ ngồi của hàng xóm (quán đứng lùi sau hàng cây, không tranh chỗ ô)
    FAR_SLOTS.forEach((_, i) => umbrella(c, farSlotX(f, i) + UMBRELLA_DX * k, gy + 0.5 * k, i))
    // sen súng ở xa bên phải (sát mép bờ bên này là chỗ lá sen của ếch, crossSectionVisitors.ts)
    lilies(c, f.bankX + (f.w - f.bankX) * 0.84, f.w, 5, true)
  }
  if (theme === 'lotus') {
    // Đầm Sen: bãi sen dày, hoa hồng, kín nửa xa mặt hồ (chừa mép bờ bên này cho lá sen của ếch)
    lilies(c, f.bankX + (f.w - f.bankX) * 0.36, f.bankX + (f.w - f.bankX) * 0.8, 9, true)
  }
  if (flood) {
    // mưa lũ: nước dâng ngập chân bờ bên kia (dải nước đục phủ mép bờ, lấn lên gốc cây)
    c.p.add('shore', 'floodWater', 22, poly([[-5, f.waterY + 1 * k], [-5, gy + 1.6 * k], [f.w * 0.3, gy + 1.2 * k], [f.w * 0.6, gy + 1.8 * k], [f.w + 5, gy + 1.3 * k], [f.w + 5, f.waterY + 1 * k]]), { opacity: 0.92 })
  }
  const sign = sx !== null ? stall(c, sx, gy - 1 * k) : null
  return { batches: c.p.batches(), lights: c.lights, sign, groundY: gy }
}

// ---------------------------------------------------------------- trời: mặt trời, trăng, sao, mây, mưa

/** Mặt trời theo giờ: 6h mọc bên trái, 18h lặn bên phải, trưa cao nhất. Ngoài 5h–19h thì không có. */
export function sunAt(hour: number, f: SceneryFrame): { x: number; y: number } | null {
  if (hour < 5 || hour >= 19) return null
  const t = Math.min(1, Math.max(0, (hour - 6) / 12))
  return { x: f.w * (0.12 + 0.76 * t), y: f.waterY - Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, t))) * f.waterY * 0.62 }
}

/** Trăng (đêm): góc trên bên phải, dưới thanh trạng thái. */
export const moonAt = (f: SceneryFrame) => ({ x: f.w * 0.7, y: f.waterY * 0.42, r: 7 * f.k })

/** Sao (đêm trời quang): các hình thoi nhỏ trong một path, rải ở nửa trên của trời. */
export function stars(f: SceneryFrame, n = 34): string {
  const rng = createRng(4231)
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const x = rng() * f.w
    const y = rng() * (f.waterY * 0.62)
    const r = (0.6 + rng() * 0.9) * Math.max(1, f.k)
    out.push(poly([[x - r, y], [x, y - r], [x + r, y], [x, y + r]]))
  }
  return out.join('')
}

/** Mây low-poly: mỗi đám vài khối dẹt nhiều cạnh chồng nhau. overcast (trời xám): nhiều mây, to, thấp hơn. */
export function clouds(theme: SkylineTheme, f: SceneryFrame, overcast: boolean): string[] {
  const rng = createRng(theme.length * 53 + 11)
  const n = overcast ? 6 : 3
  return Array.from({ length: n }, (_, i) => {
    const cx = f.w * ((i + 0.3 + rng() * 0.4) / n)
    const cy = f.waterY * (overcast ? 0.3 + rng() * 0.25 : theme === 'mountain' || theme === 'quarry' ? 0.18 + rng() * 0.12 : 0.22 + rng() * 0.2)
    const s = f.k * (overcast ? 1.5 : 1) * (0.8 + rng() * 0.5)
    const puffs = 3 + Math.floor(rng() * 2)
    const parts: string[] = []
    for (let j = 0; j < puffs; j++) {
      const px = cx + (j - (puffs - 1) / 2) * 15 * s
      const r = (11 + rng() * 6 - Math.abs(j - (puffs - 1) / 2) * 2.5) * s
      const ry = r * 0.55
      parts.push(poly([[px - r, cy], [px - r * 0.7, cy - ry * 0.8], [px - r * 0.1, cy - ry], [px + r * 0.6, cy - ry * 0.85], [px + r, cy], [px + r * 0.6, cy + ry * 0.35], [px - r * 0.6, cy + ry * 0.35]]))
    }
    return parts.join('')
  })
}

/** Vệt mưa xiên trên trời (chỉ phần trên mặt nước); vẽ hai lượt chồng theo chiều dọc để trượt xuống lặp lại liền. */
export function rainStreaks(f: SceneryFrame, n: number): string {
  const rng = createRng(911)
  const out: string[] = []
  const len = 10 * f.k
  for (let i = 0; i < n; i++) {
    const x = rng() * (f.w + 40)
    const y = rng() * f.waterY
    for (const dy of [0, -f.waterY]) out.push(`M${n1(x)} ${n1(y + dy)}l${n1(-len * 0.3)} ${n1(len)}`)
  }
  return out.join('')
}
