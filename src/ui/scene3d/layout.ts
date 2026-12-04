/**
 * Bố cục cảnh vật 3D theo địa điểm: chỗ đặt cây, cỏ, sen, đá... Hàm thuần (không đụng three, không đụng DOM) để
 * test được: không gì chắn phao và dây, máy yếu ít model hơn.
 *
 * Hai hệ toạ độ (terrain.ts): cảnh vật quanh hồ (sceneryModels, ô dù) đặt trong hệ hồ, giống nhau ở mọi chỗ ngồi;
 * đồ của từng chỗ ngồi (cây che, lau, cống, cọc tre, cầu tre) và đồ cạnh ghế người chơi đặt trong hệ nhìn của chỗ ngồi:
 * người câu ở gần (0, 0, 1,5), mặt hồ trải về phía z âm, phao ở x 0,2, z = -khoảng quăng. `allSeatModels` đặt đồ của
 * mọi chỗ ngồi vào hệ hồ (ngồi chỗ này vẫn thấy cây, lau, cống của chỗ khác bên kia hồ).
 */
import type { Quality } from '../../game/prefs'
import { createRng } from '../../sim/rng'
import type { ModelId } from './models'
import { inStallClear, type PropPlacement, stallFor } from './stall'
import { FAR_BANK_Y, highland, lakeGroundAt, lakeOf, lakeShoreDistance, lakeSurfaceAt, NEAR_BANK_Y, type P2, PLAY_BOX, polylineDistance, type SeatKind, seatPose, surfaceAt, type Theme, toLake, toView } from './terrain'
import { walkLines } from './walkways'

export type { Theme } from './terrain'

/**
 * Chỗ được đặt (bài kiểm tra cảnh, scene3d/audit.ts): `land` trên đất cả bàn chân, `water` dưới nước (sen, đá
 * giữa hồ), `edge` sát mép nước bên nào cũng được (lau, cỏ ven bờ, đá bờ), `any` không kiểm kiểu thường (phông xa, scene3d/backdrop.ts: luật riêng `distant` trong audit.ts).
 */
export type PlaceClass = 'land' | 'water' | 'edge' | 'any'

/**
 * Một model đặt trong cảnh. h: chiều cao muốn có (m); sx: hệ số co ngang so với co dọc; tint: độ sáng riêng (≈1).
 * cls: chỗ được đặt nếu khác mặc định của model (audit.ts); tag: nhóm trong bố cục, để báo lỗi dễ tìm.
 */
export type Placement = { m: ModelId; x: number; y: number; z: number; ry: number; h: number; sx: number; tint: number; cls?: PlaceClass; tag?: string }

export { FAR_BANK_Y, NEAR_BANK_Y } from './terrain'

/** Hành lang của dây và phao: từ chân người câu ra tới 16 m, rộng 2 × half quanh x = 0,2. Không vật, không đất nào được lấn vào. */
export const CORRIDOR = { x: 0.2, half: 0.8, zNear: -0.5, zFar: -16 } as const

/** Cần tay của người chơi: gốc cần (m) và độ nghiêng về phía hồ quanh trục ngang (rad). Scene3D.tsx dựng cần từ đây; people.test.ts kiểm tay người câu với tới. */
export const ROD = { butt: [0.35, 0.05, 1.95], pitch: -1.05 } as const

/** Thùng đá cạnh ghế người chơi (thùng xốp trắng, model `box` của Kenney kéo theo khối này; món mua ở quán để trên nắp). */
export const ICE_BOX = { x: 0.9, z: 1.4, w: 0.45, h: 0.3, d: 0.35 } as const
/** Xô mồi bên trái ghế người chơi (cần ở bên phải): tâm, cao, bán kính miệng xô (m). */
export const BAIT_BUCKET = { x: -0.6, z: 1.62, h: 0.24, r: 0.11 } as const

/**
 * Ô dù của người chơi (hệ nhìn): cắm sau lưng, lệch trái ghế, tán mở. Lùi ra sau camera góc ngồi câu (z = 2,05) và
 * lệch trái đủ xa để không che phao, cần ở góc ngồi câu, không che người câu ở góc rộng (camera ở x = 0 sau lưng).
 * Mọi người chơi đều có; đồ trang trí "Ô" chỉ đổi màu. Tâm cán, cao tán, bán kính tán (m).
 */
export const PLAYER_UMBRELLA = { x: -1.85, z: 2.85, h: 2.05, r: 1.05, tilt: 0.12 } as const

/** Đồ cạnh ghế người chơi bằng model: thùng xốp đựng đá (đúng khối ICE_BOX) và xô mồi. */
export function playerSeatProps(): PropPlacement[] {
  return [
    { m: 'box', x: ICE_BOX.x, y: NEAR_BANK_Y, z: ICE_BOX.z, ry: 0, size: [ICE_BOX.w, ICE_BOX.h, ICE_BOX.d], look: 'icebox', tag: 'ice box' },
    { m: 'bucket', x: BAIT_BUCKET.x, y: NEAR_BANK_Y, z: BAIT_BUCKET.z, ry: 0.7, size: [BAIT_BUCKET.r * 2, BAIT_BUCKET.h, BAIT_BUCKET.r * 2], look: 'bait-bucket', tag: 'bait bucket' },
  ]
}

export const densityOf = (q: Quality) => (q === 'low' ? 0.5 : q === 'medium' ? 1 : 1.6)

/**
 * Bán kính chân / chiều cao model (nhân thêm sx): cây là thân cây (tán được chìa ra trên nước), đá là chân đá,
 * sen là lá. Đo từ khối bao của file .glb rồi thu lại cho vừa phần chạm đất. Dùng để dàn cây khỏi đâm nhau
 * và trong bài kiểm tra cảnh (audit.ts).
 */
export const FOOT: Record<ModelId, number> = {
  tree_default: 0.04,
  tree_oak: 0.04,
  tree_fat: 0.045,
  tree_palmTall: 0.03,
  tree_palmBend: 0.03,
  tree_pineRoundA: 0.04,
  tree_pineTallA: 0.035,
  crops_bambooStageA: 0.1,
  crops_bambooStageB: 0.06,
  plant_bush: 0.55,
  plant_bushLarge: 0.5,
  grass: 0.5,
  grass_large: 0.5,
  plant_flatTall: 0.3,
  lily_large: 1.15,
  lily_small: 2,
  rock_largeA: 1.2,
  rock_smallA: 0.75,
  rock_tallA: 0.35,
  stone_largeB: 0.8,
  log: 1.6,
  stump_old: 0.55,
}
const SOFT = new Set<ModelId>(['plant_bush', 'plant_bushLarge', 'grass', 'grass_large', 'plant_flatTall', 'lily_large', 'lily_small'])
export const isRock = (m: ModelId) => m.startsWith('rock_') || m.startsWith('stone_')
/** Bán kính chân (m) của một bản đặt. */
export const footprint = (p: Placement) => Math.max(0.06, FOOT[p.m] * p.h * p.sx)
/** Bán kính phần cứng (thân cây, đá) để xét đâm nhau; 0 = mềm (cỏ, bụi, sen, lau) hoặc phông nền (vách đá). */
export const solidRadius = (p: Placement) => (SOFT.has(p.m) || p.tag === 'cliff' ? 0 : isRock(p.m) ? footprint(p) * 0.8 : footprint(p))

// ---------------------------------------------------------------- cảnh vật quanh hồ (hệ hồ)

/** Chỗ dọn trống quanh mỗi chỗ ngồi (m, quanh người câu): không cây cao, mỏm đá cao (camera xoay quanh người câu xa tới 12 m). */
const SEAT_TALL_CLEAR = 11
/** Vật thấp (bụi, đá, gốc cây) cũng chừa sau lưng và hai bên người câu chừng này (hệ nhìn của chỗ ngồi). */
const SEAT_LOW_CLEAR = { x: 4.5, zFront: -0.5, zBack: 7 } as const
/** Lối đi: người (bán kính 0,3) đi qua không chạm vật cứng, bụi cây. */
const LANE_CLEAR = 0.45

/** Một điểm trên đường cơ sở dọc bờ: chỗ, pháp tuyến quay ra phía đất. */
type ShorePoint = { x: number; z: number; nx: number; nz: number }

/** Lấy mẫu dọc mép nước trơn (terrain.ts): hàm trả về điểm theo quãng u ∈ [0, 1) của tổng chiều dài các bờ. */
function shoreSampler(theme: Theme) {
  const g = lakeOf(theme)
  const segs: { a: P2; b: P2; n: P2; len: number }[] = []
  const inWater = (x: number, z: number) => lakeGroundAt(theme, x, z).kind === 'water'
  for (const line of g.smooth) {
    const pts = line.pts
    const n = pts.length
    for (let i = 0; i < (line.closed ? n : n - 1); i++) {
      const a = pts[i]!
      const b = pts[(i + 1) % n]!
      // sông: bỏ hai đầu khúc sông sát mép khung
      if (!line.closed && (Math.abs(a[0]) > 74 || Math.abs(b[0]) > 74)) continue
      const dx = b[0] - a[0]
      const dz = b[1] - a[1]
      const len = Math.hypot(dx, dz) || 1e-9
      let nrm: P2 = [-dz / len, dx / len]
      const mx = (a[0] + b[0]) / 2
      const mz = (a[1] + b[1]) / 2
      // pháp tuyến quay ra phía đất (đo trên mép trơn, chưa khoét bậc câu)
      if (inWater(mx + nrm[0] * 5, mz + nrm[1] * 5) && !inWater(mx - nrm[0] * 5, mz - nrm[1] * 5)) nrm = [-nrm[0], -nrm[1]]
      segs.push({ a, b, n: nrm, len })
    }
  }
  const total = segs.reduce((s, x) => s + x.len, 0)
  return (u: number): ShorePoint => {
    let left = (((u % 1) + 1) % 1) * total
    for (const s of segs) {
      if (left <= s.len) {
        const t = left / s.len
        return { x: s.a[0] + (s.b[0] - s.a[0]) * t, z: s.a[1] + (s.b[1] - s.a[1]) * t, nx: s.n[0], nz: s.n[1] }
      }
      left -= s.len
    }
    const s = segs.at(-1)!
    return { x: s.b[0], z: s.b[1], nx: s.n[0], nz: s.n[1] }
  }
}

/**
 * Chỗ này có được đặt vật không: không lấn hành lang dây và phao của chỗ ngồi nào, không lên bậc câu, không chắn quanh
 * người câu (vật cao), không chắn lối đi và quán nước, trong khung khu chơi.
 */
function placeable(theme: Theme) {
  const g = lakeOf(theme)
  const lines = walkLines(theme)
  const stall = stallFor(theme)
  return (x: number, z: number, r: number, o: { tall?: boolean; solid?: boolean; low?: boolean }) => {
    if (x < PLAY_BOX.x0 + 3 || x > PLAY_BOX.x1 - 3 || z < PLAY_BOX.z0 + 2 || z > PLAY_BOX.z1 - 1.5) return false
    for (const s of g.seats) {
      const [lx, lz] = toView(s.pose, x, z)
      // hành lang dây và phao (chừa thêm 0,3 m)
      if (lx + r > CORRIDOR.x - CORRIDOR.half - 0.3 && lx - r < CORRIDOR.x + CORRIDOR.half + 0.3 && lz - r < CORRIDOR.zNear + 0.3 && lz + r > CORRIDOR.zFar - 0.5) return false
      if (o.tall && Math.hypot(lx - 0.04, lz - 1.5) < SEAT_TALL_CLEAR + r) return false
      if ((o.solid || o.low) && Math.abs(lx) < SEAT_LOW_CLEAR.x + r && lz > SEAT_LOW_CLEAR.zFront - r && lz < SEAT_LOW_CLEAR.zBack + r) return false
    }
    if (lakeGroundAt(theme, x, z).kind === 'land' && (lakeGroundAt(theme, x, z) as { y: number }).y < FAR_BANK_Y && !o.low) return false
    if (o.solid || o.low) for (const l of lines) if (polylineDistance(l.pts, l.closed, x, z) < r + LANE_CLEAR) return false
    if (stall && inStallClear(stall, x, z, r)) return false
    return true
  }
}

/** Cả vòng chân (tâm và 8 điểm trên vòng bán kính r) đúng là đất cùng một mặt, hay đúng là nước. */
function footOk(theme: Theme, x: number, z: number, r: number, want: 'land' | 'water') {
  const g0 = lakeGroundAt(theme, x, z)
  if (g0.kind !== want) return false
  for (let k = 0; k < 16; k++) {
    const g = lakeGroundAt(theme, x + Math.cos((k / 16) * Math.PI * 2) * r * 1.08, z + Math.sin((k / 16) * Math.PI * 2) * r * 1.08)
    if (g.kind !== want) return false
    if (g.kind === 'land' && g0.kind === 'land' && Math.abs(g.y - g0.y) > 0.01) return false
  }
  return true
}

const TREES: Record<Theme, { far: ModelId[]; side: ModelId[] }> = {
  // hồ dịch vụ: cây tán tròn trồng quanh bờ
  fee_pond: { far: ['tree_default', 'tree_oak', 'tree_fat'], side: ['tree_oak', 'tree_default'] },
  // bến sông làng: lũy tre là chính, xen dừa
  river: { far: ['crops_bambooStageB', 'crops_bambooStageB', 'tree_palmTall', 'crops_bambooStageB', 'crops_bambooStageB', 'tree_palmBend'], side: ['crops_bambooStageB', 'tree_palmBend', 'crops_bambooStageB', 'tree_palmTall'] },
  // hồ núi: thông
  mountain: { far: ['tree_pineTallA', 'tree_pineRoundA', 'tree_pineTallA'], side: ['tree_pineRoundA', 'tree_pineTallA'] },
  // hồ sen: cây tán tròn ven làng, xen dừa
  lotus: { far: ['tree_fat', 'tree_default', 'tree_palmTall', 'tree_oak', 'tree_fat'], side: ['tree_oak', 'tree_palmBend', 'tree_default'] },
  // moong đá: thông lưa thưa bám ghềnh
  quarry: { far: ['tree_pineRoundA', 'tree_pineTallA'], side: ['tree_pineRoundA'] },
  // Sông Amazon: rừng mưa, cây tán rộng là chính, xen cọ
  amazon: { far: ['tree_fat', 'tree_default', 'tree_oak', 'tree_palmTall', 'tree_fat', 'tree_oak'], side: ['tree_fat', 'tree_palmBend', 'tree_oak', 'tree_default'] },
}

const isBamboo = (m: ModelId) => m.startsWith('crops_bamboo')
const isPalm = (m: ModelId) => m.startsWith('tree_palm')

/** Đám sen súng (hệ hồ): tâm, bán kính, số lá, trên mặt nước. */
const LILY_PATCHES: Record<Theme, { x: number; z: number; r: number; n: number }[]> = {
  fee_pond: [
    { x: -6, z: -12, r: 3.6, n: 14 },
    { x: 8, z: -24, r: 2.6, n: 7 },
    { x: 20.5, z: -12, r: 2.2, n: 6 },
  ],
  river: [
    { x: -8, z: -4, r: 2.6, n: 8 },
    { x: 12, z: -5.5, r: 1.8, n: 4 },
    { x: -38, z: -24, r: 2.4, n: 5 },
  ],
  mountain: [{ x: -17, z: -1, r: 2, n: 5 }],
  // Đầm Sen: bãi sen kín vụng tây (chỗ "Mép bãi sen") và rải rác khắp hồ, chừa hành lang dây của các chỗ ngồi
  lotus: [
    { x: -17, z: -15, r: 6, n: 40 },
    { x: -9, z: -25, r: 4.5, n: 24 },
    { x: 9, z: -23, r: 4, n: 18 },
    { x: 14, z: -10, r: 3, n: 12 },
    { x: -9, z: -6, r: 2.6, n: 8 },
  ],
  // moong đá: nước sâu, không có sen
  quarry: [],
  // Sông Amazon: nước chảy, đục, không có sen (chủ dự án: trên sông chỉ có gỗ trôi và cá sấu)
  amazon: [],
}

/**
 * Cảnh vật dựng bằng model của một địa điểm (hệ hồ, cùng cho mọi chỗ ngồi): cây quanh hồ, cây sát mép nước, bụi
 * sau lối đi, cỏ ven bờ, sen, lau, đá, gốc cây, khúc gỗ, vách đá. Rải dọc mép nước trơn theo khoảng cách ra phía đất,
 * chừa hành lang dây và phao của mọi chỗ ngồi, quanh người câu, lối đi, quán nước. Máy yếu (low) ít cây, bỏ cỏ lặt vặt.
 * Tất định: cùng địa điểm, cùng mức đồ hoạ thì cùng bố cục.
 */
export function sceneryModels(theme: Theme, quality: Quality): Placement[] {
  const density = densityOf(quality)
  const rng = createRng(theme.length * 131 + 17)
  const at = shoreSampler(theme)
  const ok = placeable(theme)
  const out: Placement[] = []
  const n = (k: number) => Math.round(k * density)
  const full = quality !== 'low'
  const t = TREES[theme]
  let tag = ''
  let cls: PlaceClass | undefined
  const group = (tg: string, c?: PlaceClass) => {
    tag = tg
    cls = c
  }
  /** vật cứng đã đặt: không cho đè nhau */
  const solids: { x: number; z: number; r: number }[] = []
  const free = (x: number, z: number, r: number) => solids.every((s) => Math.hypot(s.x - x, s.z - z) >= s.r + r + 0.05)
  /**
   * Thử đặt một model ở (x, z): đúng chỗ (đất, nước, mép nước), không lấn chỗ cấm, không đè vật cứng; độ cao theo mặt
   * đất (hoặc mặt nước) chỗ đó cộng `off`. Rút đủ số ngẫu nhiên dù đặt được hay không, để bố cục tất định.
   */
  const put = (m: ModelId, x: number, z: number, h: number, sx = 1, off = 0, o: { tall?: boolean; low?: boolean } = {}) => {
    const ry = rng() * Math.PI * 2
    const tint = 0.88 + rng() * 0.2
    const p: Placement = { m, x, y: 0, z, ry, h, sx, tint, tag, ...(cls ? { cls } : {}) }
    const r = footprint(p)
    const solid = solidRadius(p)
    const where = cls ?? (m.startsWith('lily_') ? 'water' : m === 'plant_flatTall' || m === 'stone_largeB' ? 'edge' : 'land')
    if (!ok(x, z, Math.max(r, solid), { tall: o.tall, solid: solid > 0 || m === 'plant_bush' || m === 'plant_bushLarge', low: o.low })) return false
    if (where === 'land' && !footOk(theme, x, z, r, 'land')) return false
    if (where === 'water' && !footOk(theme, x, z, r, 'water')) return false
    if (where === 'edge' && lakeShoreDistance(theme, x, z, 3) > 2.5) return false
    if (solid > 0 && !free(x, z, solid)) return false
    p.y = (where === 'water' ? 0.04 : lakeSurfaceAt(theme, x, z)) + off
    if (solid > 0) solids.push({ x, z, r: solid })
    out.push(p)
    return true
  }
  /** điểm cách mép nước trơn d m về phía đất (d âm: ra phía nước), ở quãng u */
  const off = (u: number, d: number): [number, number] => {
    const s = at(u)
    return [s.x + s.nx * d, s.z + s.nz * d]
  }
  // tre mọc thành bụi: thêm một khóm thấp hơn sát bên cho dày
  const tree = (m: ModelId, x: number, z: number, h: number, palm: number) => {
    if (put(m, x, z, isPalm(m) ? h * palm : h, isBamboo(m) ? 1.1 : 1, 0, { tall: true }) && isBamboo(m)) put(m, x + 0.7, z + 0.4, h * 0.75, 1.1, 0, { tall: true })
  }

  // cây quanh hồ: một vành sau lối đi (xa mép nước 6–16 m), rồi vài cây sát mép nước tán chìa ra mặt hồ
  group('far trees')
  for (let i = 0; i < n(34); i++) {
    const u = (i + rng() * 0.8) / n(34)
    const [x, z] = off(u, 6 + rng() * 10)
    tree(t.far[i % t.far.length]!, x, z, 3 + rng() * 4, 1.15)
  }
  group('side trees')
  for (let i = 0; i < n(14); i++) {
    const [x, z] = off(rng(), 1.3 + rng() * 1.3)
    tree(t.side[i % t.side.length]!, x, z, 2.5 + rng() * 3, 1.2)
  }
  // bụi cây sau lối đi (không che hàng xóm, họ không đi xuyên bụi); cỏ lưa thưa ven bờ
  group('far bushes')
  for (let i = 0; i < n(highland(theme) ? 8 : 14); i++) {
    const [x, z] = off(rng(), 5 + rng() * 2.5)
    put(i % 2 ? 'plant_bush' : 'plant_bushLarge', x, z, 0.7 + rng() * 0.6)
  }
  group('shore grass')
  if (full)
    for (let i = 0; i < n(20); i++) {
      const [x, z] = off(rng(), 0.6 + rng() * 2.4)
      put(i % 3 ? 'grass' : 'grass_large', x, z, 0.25 + rng() * 0.2, 1, 0, { low: true })
    }
  // sen súng
  group('sen')
  for (const lp of LILY_PATCHES[theme])
    for (let i = 0; i < Math.max(2, Math.round(lp.n * Math.min(1, density))); i++) {
      const a = rng() * Math.PI * 2
      const rr = Math.sqrt(rng()) * lp.r
      put(i % 3 ? 'lily_small' : 'lily_large', lp.x + Math.cos(a) * rr, lp.z + Math.sin(a) * rr, i % 3 ? 0.1 : 0.3)
    }

  if (theme === 'fee_pond' || theme === 'lotus') {
    group('stump')
    for (const u of [0.37, 0.62, 0.9]) {
      const [x, z] = off(u, 6.4)
      if (put('stump_old', x, z, 0.5)) break
    }
  }

  if (theme === 'river') {
    // lau sậy ven sông: khóm mọc sát mép nước, nửa trên bờ nửa dưới nước
    group('river reeds', 'edge')
    for (let i = 0; i < n(30); i++) {
      const [x, z] = off(rng(), -1.2 + rng() * 2)
      put(i % 4 ? 'plant_flatTall' : 'grass_large', x, z, (0.6 + rng() * 0.7) * 0.9, 0.45)
    }
    group('log, stump')
    for (const [m, u, h] of [['log', 0.18, 0.35], ['stump_old', 0.7, 0.45], ['log', 0.55, 0.35]] as const) {
      const [x, z] = off(u, 6.6)
      put(m, x, z, h)
    }
    // vài bụi tre non lẫn giữa lũy
    group('young bamboo')
    for (let i = 0; i < n(8); i++) {
      const [x, z] = off(rng(), 5.2 + rng() * 2)
      put('crops_bambooStageA', x, z, 1.4 + rng() * 0.8, 0.8, 0, { tall: true })
    }
  }

  if (theme === 'amazon') {
    // rừng mưa: thêm hai vành cây cao tán rộng dày đặc sau hàng cây quanh sông, cây sát mép nước chìa tán ra mặt sông,
    // cọ lá to và bụi rậm dưới tán, vài khúc gỗ đổ trên bờ. Dây leo, bạnh rễ dựng bằng khối (jungleExtras).
    group('rainforest')
    for (let i = 0; i < n(70); i++) {
      const u = (i + rng() * 0.8) / n(70)
      const [x, z] = off(u, 7 + rng() * 14)
      put(t.far[i % t.far.length]!, x, z, 8 + rng() * 7, 1.25 + rng() * 0.35, 0, { tall: true })
    }
    group('river edge trees')
    for (let i = 0; i < n(26); i++) {
      const [x, z] = off(rng(), 1.6 + rng() * 2)
      put(i % 3 === 1 ? 'tree_palmBend' : 'tree_fat', x, z, 5 + rng() * 4, 1.3, 0, { tall: true })
    }
    group('understory palms')
    for (let i = 0; i < n(30); i++) {
      const [x, z] = off(rng(), 4.5 + rng() * 8)
      put('tree_palmBend', x, z, 1.8 + rng() * 1.4, 1.1, 0, { tall: true })
    }
    group('undergrowth')
    for (let i = 0; i < n(40); i++) {
      const [x, z] = off(rng(), 2.2 + rng() * 9)
      put(i % 3 ? 'plant_bushLarge' : 'plant_bush', x, z, 0.9 + rng() * 0.9)
    }
    group('fallen log')
    for (const u of [0.12, 0.33, 0.58, 0.81]) {
      const [x, z] = off(u, 6.2)
      put('log', x, z, 0.45)
    }
  }

  if (theme === 'quarry') {
    // vách moong: mỏm đá cao chen nhau sau lối đi quanh cả hồ, trừ khoảng bờ nam sau lưng chỗ ngồi mặc định
    group('quarry wall')
    for (let i = 0; i < n(46); i++) {
      const u = (i + rng() * 0.6) / n(46)
      const [x, z] = off(u, 6.5 + rng() * 3)
      if (z > -2) continue
      put('rock_tallA', x, z, 4 + rng() * 5, 1.5 + rng() * 0.8, -0.2, { tall: true })
    }
  }

  if (highland(theme)) {
    // vách đá sau rừng thông bờ bắc: dãy mỏm đá cao chen nhau (model vách đá của bộ Kenney nhìn như khối hộp, nên không dùng)
    const crags = n(14)
    for (let i = 0; i < crags; i++) {
      const x = -54 + (i + 0.5) * (108 / crags) + (rng() - 0.5) * 5
      const z = -38.5 - rng() * 2
      out.push({ m: 'rock_tallA', x, y: FAR_BANK_Y - 0.4, z, ry: rng() * Math.PI * 2, h: 4 + rng() * 5, sx: 1.5 + rng() * 0.8, tint: 0.78 + rng() * 0.2, tag: 'cliff' })
    }
    // đá lởm chởm sát mép nước, nửa trên bờ nửa dưới nước
    group('shore rocks', 'edge')
    for (let i = 0; i < n(16); i++) {
      const [x, z] = off(rng(), -0.5 + rng() * 1.1)
      put(i % 3 ? 'rock_smallA' : 'rock_largeA', x, z, i % 3 ? 0.35 + rng() * 0.5 : 0.3 + rng() * 0.3, 1, -0.1, { low: true })
    }
    group('shore stones', 'edge')
    for (let i = 0; i < n(6); i++) {
      const [x, z] = off(rng(), -1 + rng() * 1.6)
      put('stone_largeB', x, z, 0.35 + rng() * 0.3, 1, -0.15, { low: true })
    }
    // mỏm đá cao ven bờ: chân dưới nước hoặc vùi trong bờ đá
    group('shore crags', 'edge')
    for (let i = 0; i < n(6); i++) {
      const [x, z] = off(rng(), -0.8 + rng() * 1.6)
      put('rock_tallA', x, z, 2 + rng() * 1.5, 1, -0.2, { tall: true })
    }
    group('log')
    for (const u of [0.3, 0.45, 0.8]) {
      const [x, z] = off(u, 6.6)
      if (put('log', x, z, 0.35)) break
    }
    group('rocks, grass')
    if (full)
      for (let i = 0; i < 10; i++) {
        const [x, z] = off(rng(), 1.6 + rng() * 2)
        put(i % 2 ? 'rock_smallA' : 'grass', x, z, 0.3, 1, 0, { low: true })
      }
  }
  return out
}

/**
 * Bến gỗ Sông Amazon ở chỗ ngồi mặc định (hệ nhìn của chỗ đó; amazon3d.tsx dựng): sàn ván gác từ bậc đất ra mặt sông,
 * cọc chân chìm dưới nước. Mép ngoài dừng trước hành lang dây (z = -0,5), mép phải chừa đường cá sấu trộm cá bò lên.
 */
export const JETTY = { x0: -1.5, x1: 1.4, zFront: -0.4, zBack: 3, plank: 0.3 } as const

/** Bán kính tán (m) theo chiều cao model, nhân sx: dây leo rủ từ mép tán xuống (ước từ khối bao model Kenney). */
const CROWN: Partial<Record<ModelId, number>> = { tree_fat: 0.34, tree_default: 0.3, tree_oak: 0.36, tree_palmTall: 0.3, tree_palmBend: 0.34 }

/** Một sợi dây leo rủ (hệ hồ): đỉnh ở (x, top, z), dài len, xoay ry; một rễ bạnh: tấm dựng đứng chân cây. */
export type Vine = { x: number; z: number; top: number; len: number; ry: number }
export type Root = { x: number; z: number; y: number; h: number; len: number; ry: number }

/**
 * Dây leo rủ từ tán và rễ bạnh ở chân các cây rừng mưa (Sông Amazon; nơi khác không có), hệ hồ, tất định. Dây chỉ rủ
 * ở chỗ không lấn hành lang dây và phao của chỗ ngồi nào (tán chìa ra mặt nước thì dây cũng rủ xuống nước, như thật);
 * máy yếu ít dây hơn. Scene3D vẽ gộp mỗi loại một InstancedMesh.
 */
export function jungleExtras(theme: Theme, quality: Quality): { vines: Vine[]; roots: Root[] } {
  if (theme !== 'amazon') return { vines: [], roots: [] }
  const trees = sceneryModels(theme, quality).filter((p) => CROWN[p.m] !== undefined && p.h >= 4)
  const rng = createRng(4049)
  const per = quality === 'low' ? 1 : quality === 'medium' ? 3 : 4
  const seats = lakeOf(theme).seats
  const clear = (x: number, z: number) =>
    seats.every((s) => {
      const [lx, lz] = toView(s.pose, x, z)
      return !(Math.abs(lx - CORRIDOR.x) < CORRIDOR.half + 0.6 && lz < CORRIDOR.zNear + 0.5 && lz > CORRIDOR.zFar - 1) && Math.hypot(lx, lz - 1.5) > 2.5
    })
  const vines: Vine[] = []
  const roots: Root[] = []
  for (const t of trees) {
    const crown = CROWN[t.m]! * t.h * t.sx
    const palm = t.m.startsWith('tree_palm')
    for (let k = 0; k < (palm ? 1 : per); k++) {
      const a = rng() * Math.PI * 2
      const rr = crown * (0.45 + rng() * 0.45)
      const x = t.x + Math.cos(a) * rr
      const z = t.z + Math.sin(a) * rr
      const top = t.y + t.h * (palm ? 0.8 : 0.55 + rng() * 0.1)
      const len = Math.min(top - 0.25, t.h * (0.25 + rng() * 0.3))
      if (clear(x, z)) vines.push({ x, z, top, len, ry: rng() * Math.PI })
    }
    if (!palm && t.h >= 7)
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + rng()
        const len = 0.5 + t.h * 0.05
        roots.push({ x: t.x + Math.cos(a) * len * 0.45, z: t.z + Math.sin(a) * len * 0.45, y: t.y, h: 0.35 + t.h * 0.06, len, ry: Math.PI / 2 - a })
      }
  }
  return { vines, roots }
}

/**
 * Ô dù câu (dựng bằng khối) cắm trên bờ hồ dịch vụ, giữa các chỗ ngồi; chừa lối đi, quanh người câu, quán. Hệ hồ.
 * Bán kính chân 0,12 m (cán dù), tán cao 2 m.
 */
export function umbrellasOf(theme: Theme): { x: number; z: number; h: number }[] {
  if (theme !== 'fee_pond' && theme !== 'lotus') return []
  const at = shoreSampler(theme)
  const ok = placeable(theme)
  const out: { x: number; z: number; h: number }[] = []
  for (let i = 0; i < 24 && out.length < 6; i++) {
    const s = at(i / 24 + 0.013)
    const x = s.x + s.nx * 2.2
    const z = s.z + s.nz * 2.2
    if (ok(x, z, 0.2, { tall: true, solid: true }) && footOk(theme, x, z, 0.12, 'land') && out.every((u) => Math.hypot(u.x - x, u.z - z) > 8)) out.push({ x, z, h: 2 })
  }
  return out
}

/** Đặt một vật của hệ nhìn chỗ ngồi `kind` vào hệ hồ. */
export function seatToLake<T extends { x: number; z: number; ry: number }>(theme: Theme, kind: SeatKind, p: T): T {
  const pose = seatPose(theme, kind)
  const [x, z] = toLake(pose, p.x, p.z)
  return { ...p, x, z, ry: p.ry + pose.ry }
}

/** Model của mọi chỗ ngồi ở địa điểm này, trong hệ hồ (Scene3D.tsx vẽ hết: ngồi chỗ này vẫn thấy cây, lau của chỗ khác). */
export function allSeatModels(theme: Theme): Placement[] {
  return lakeOf(theme).seats.flatMap((s) => seatModels(s.kind, theme).map((p) => ({ ...seatToLake(theme, s.kind, p), tag: `${p.tag ? `${p.tag} ` : ''}@${s.kind}` })))
}

/** Model của một chỗ ngồi, trong hệ nhìn của chỗ đó: cây che trên đầu, bãi lau trước mặt, đá quanh cống. Cọc tre chỗ nước sâu vẫn dựng bằng khối. */
export function seatModels(kind: SeatKind, theme: Theme): Placement[] {
  const items = seatModelsOf(kind, theme)
  const [tag, cls] = kind === 'shade' ? ['shade tree'] : kind === 'reeds' ? ['reed bed', 'edge' as const] : kind === 'inlet' ? ['culvert rocks', 'edge' as const] : ['']
  return items.map((p) => ({ ...p, tag, ...(cls ? { cls } : {}) }))
}

function seatModelsOf(kind: SeatKind, theme: Theme): Placement[] {
  const rng = createRng(77)
  const p = (m: ModelId, x: number, y: number, z: number, h: number, sx = 1, ry = 0): Placement => ({ m, x, y, z, ry, h, sx, tint: 1 })
  /** đứng trên mặt đất (hoặc mặt nước) chỗ ngồi này, thấp hơn `off` */
  const ground = (x: number, z: number, off = 0) => surfaceAt(theme, x, z, kind) + off
  if (kind === 'shade') {
    // cây mọc trên doi đất bên trái chỗ ngồi (terrain.ts), tán chìa ra trên đầu và mặt nước
    if (theme === 'river') return [p('crops_bambooStageB', -2.6, ground(-2.6, -0.6), -0.6, 6.2, 0.9, 0.3), p('crops_bambooStageB', -3.6, ground(-3.6, -1.8), -1.8, 5.4, 0.85, 1.4), p('crops_bambooStageB', -2.2, ground(-2.2, -2.6), -2.6, 5.8, 0.8, 2.5), p('crops_bambooStageA', -1.7, ground(-1.7, -0.9), -0.9, 2.2, 0.9, 0.8)]
    if (highland(theme)) return [p('tree_pineRoundA', -3.0, ground(-3, -2.6), -2.6, 5.9, 1.3, 0.4), p('tree_pineTallA', -4.6, ground(-4.6, -3.4), -3.4, 6, 1, 1.1)]
    // cây thấp, tán xoè rộng: từ chỗ ngồi vẫn thấy tán che ngang tầm mắt như cây si cũ
    return [p('tree_oak', -3.3, ground(-3.3, -1.9), -1.9, 3.6, 1.8, 0.6)]
  }
  if (kind === 'reeds') {
    // cùng chỗ với 36 cọng lau cũ, mỗi chỗ thứ hai một khóm (khóm model dày hơn một cọng)
    return Array.from({ length: 36 }, (_, i) => {
      const left = rng() < 0.5
      const x = left ? -3.5 + rng() * 3 : 1.6 + rng() * 2.6
      const z = -1.2 - rng() * 2.6
      const h = 0.7 + rng() * 0.8
      const ry = rng() * Math.PI * 2
      const tint = 0.85 + rng() * 0.25
      return { m: i % 4 ? 'plant_flatTall' : 'grass_large', x, y: 0, z, ry, h: i % 4 ? h * 0.85 : h * 0.5, sx: 0.3, tint } as Placement
    }).filter((p, i) => i % 2 === 0 && (p.x < -0.9 || p.x > 1.5)) // chừa khoảng trước mặt cho dây và phao
  }
  // đá kè quanh miệng cống, nửa trên bờ nửa dưới nước
  if (kind === 'inlet') return [p('rock_smallA', -2.4, ground(-2.4, -1, -0.05), -1.0, 0.22, 1, 0.5), p('rock_smallA', -3.3, ground(-3.3, -2.5, -0.05), -2.5, 0.2, 1, 2), p('rock_smallA', -2.5, ground(-2.5, -2.2, -0.08), -2.2, 0.2, 1, 1)]
  return []
}

// ---------------------------------------------------------------- đồ dựng bằng khối (vị trí ở đây để bài kiểm tra cảnh thấy)

/** Cọc tre chỗ nước sâu (hệ nhìn của chỗ `deep`): [x, z], cọc cao STAKE_H, tâm ở STAKE_Y (chân cắm dưới nước). */
export const STAKES: readonly (readonly [number, number])[] = [
  [-2.4, -4.5],
  [-2.1, -4.9],
  [2.8, -6],
]
export const STAKE_H = 1.4
export const STAKE_Y = 0.4
/** Cống nước (hệ nhìn của chỗ "inlet"): ống nằm ngang dọc trục x, miệng ống quay ra nước (phía +x), bọt trắng trước miệng. */
export const CULVERT = { x: -3.2, y: 0.25, z: -1.6, r: 0.35, len: 1.4, foamX: 1.1, foamR: 0.7 } as const
/** Cầu tre ở bến sông (hệ nhìn của chỗ mặc định, cầu tre bến làng): các tấm ván nối nhau từ bờ ra (tấm đầu tiên ở z, tấm sau nối dần ra sông về -z). */
export const BRIDGE = { x: 6, y: 0.22, z: 0.7, planks: 4, step: 0.9, w: 1.4, d: 0.8 } as const // tấm đầu gác lên mép bờ gần
