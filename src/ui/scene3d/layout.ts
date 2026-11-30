/**
 * Bố cục cảnh vật 3D theo địa điểm: chỗ đặt cây, cỏ, sen, đá... Hàm thuần (không đụng three, không đụng DOM) để
 * test được: không gì chắn phao và dây, máy yếu ít model hơn.
 *
 * Trục: người câu ở gần gốc (0, 0, 2), mặt hồ trải về phía z âm, phao ở x 0.2, z = -khoảng quăng. Đất và nước
 * (bờ gần, bờ xa, bờ hai bên, doi đất của từng chỗ ngồi) mô tả ở terrain.ts; vật trên bờ lấy độ cao từ đó.
 */
import type { Quality } from '../../game/prefs'
import { createRng, type Rng } from '../../sim/rng'
import type { ModelId } from './models'
import { NPC_SPOTS } from './people'
import { inStallClear, type PropPlacement, stallFor } from './stall'
import { FAR_BANK_Y, groundAt, NEAR_BANK_Y, type SeatKind, surfaceAt, waterSpan } from './terrain'

export type Theme = 'fee_pond' | 'river' | 'mountain'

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

/** Đồ cạnh ghế người chơi bằng model: thùng xốp đựng đá (đúng khối ICE_BOX) và xô mồi. */
export function playerSeatProps(): PropPlacement[] {
  return [
    { m: 'box', x: ICE_BOX.x, y: NEAR_BANK_Y, z: ICE_BOX.z, ry: 0, size: [ICE_BOX.w, ICE_BOX.h, ICE_BOX.d], look: 'icebox', tag: 'ice box' },
    { m: 'bucket', x: BAIT_BUCKET.x, y: NEAR_BANK_Y, z: BAIT_BUCKET.z, ry: 0.7, size: [BAIT_BUCKET.r * 2, BAIT_BUCKET.h, BAIT_BUCKET.r * 2], look: 'bait-bucket', tag: 'bait bucket' },
  ]
}

export const densityOf = (q: Quality) => (q === 'low' ? 0.5 : q === 'medium' ? 1 : 1.6)

type Spot = { x: number; z: number; h: number }
function scatter(rng: Rng, n: number, f: (rng: Rng, i: number) => Spot) {
  return Array.from({ length: n }, (_, i) => f(rng, i))
}

/**
 * Bố cục gốc từ thời còn dựng bằng khối (giữ nguyên thứ tự gọi RNG để cây, núi, ô dù nằm đúng chỗ cũ).
 * far/side: cây bờ xa và hai bên; lotus: đám sen hồ dịch vụ; reeds: lau bờ sông; umbrellas: ô dù bờ xa.
 * (Núi xa của hồ núi giờ ở phông xa, scene3d/backdrop.ts; không còn rút số ngẫu nhiên cho núi, mà sau núi cũng
 * chỉ còn ô dù, hồ núi không có ô dù, nên các vật khác vẫn nằm đúng chỗ cũ.)
 */
export function baseLayout(theme: Theme, density: number) {
  const rng = createRng(theme.length * 977 + 3)
  return {
    far: scatter(rng, Math.round(26 * density), (r) => ({ x: (r() - 0.5) * 80, z: -31 - r() * 8, h: 3 + r() * 4 })),
    // cây hai bên: trên bờ hai bên hồ (hồ dịch vụ, hồ núi); bến sông không có bờ hai bên nên cây đứng ở bờ bên này
    side: scatter(rng, Math.round(10 * density), (r, i) => {
      const s = i % 2 ? 1 : -1
      const off = r()
      if (theme === 'river') return { x: s * (14 + off * 10), z: 2.2 + r() * 5, h: 2.5 + r() * 3 }
      const z = -6 - r() * 22
      return { x: s * (Math.abs(waterSpan(theme, z)[s > 0 ? 1 : 0]) + 1.2 + off * 6), z, h: 2.5 + r() * 3 }
    }),
    lotus: scatter(rng, theme === 'fee_pond' ? 14 : 0, (r) => ({ x: -8 + r() * 5, z: -6 - r() * 8, h: 0.4 + r() * 0.4 })),
    reeds: scatter(rng, theme === 'river' ? Math.round(30 * density) : 0, (r, i) => ({ x: (i % 2 ? 1 : -1) * (4 + r() * 8), z: -1.5 - r() * 3, h: 0.6 + r() * 0.7 })),
    // ô dù cắm trên bờ xa, giữa các chỗ ngồi của hàng xóm (trước đây z -27,5: chân ô đứng trên mặt nước)
    umbrellas: scatter(rng, theme === 'fee_pond' ? 6 : 0, (r, i) => ({ x: -20 + i * 8 + r(), z: -28.7, h: 2 })),
  }
}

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

/**
 * Dàn vật cứng khỏi đâm nhau (rải ngẫu nhiên thì thỉnh thoảng hai gốc cây trùng chỗ): vật đặt sau bị đẩy dần ra
 * xa hồ theo trục x tới khi trống; vật có yOff thì đặt lại độ cao theo mặt đất chỗ mới. Tất định.
 */
function settle(out: Placement[], theme: Theme, seat: SeatKind, yOff: Map<Placement, number>) {
  const placed: Placement[] = []
  // sen chỉ mọc dưới nước: doi đất của chỗ ngồi (terrain.ts) phủ lên thì bỏ
  const wet = (p: Placement) => {
    const r = footprint(p)
    return Array.from({ length: 9 }, (_, k) => k).every((k) => groundAt(theme, p.x + (k ? Math.cos((k / 8) * Math.PI * 2) * r : 0), p.z + (k ? Math.sin((k / 8) * Math.PI * 2) * r : 0), seat).kind === 'water')
  }
  out = out.filter((p) => !p.m.startsWith('lily_') || wet(p))
  for (const p of out) {
    const r = solidRadius(p)
    if (r > 0) {
      const dir = p.x < 0 ? -1 : 1
      for (let k = 0; k < 40 && placed.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < r + solidRadius(q)); k++) p.x += dir * 0.3
      placed.push(p)
    }
    const off = yOff.get(p)
    if (off !== undefined) p.y = surfaceAt(theme, p.x, p.z, seat) + off
  }
  return out
}

/** Xa chỗ ngồi của hàng xóm (đá, gốc cây không chắn chỗ ngồi và lối vào chỗ). */
const clearOfNeighbours = (x: number, gap: number) => NPC_SPOTS.every(([sx]) => Math.abs(sx - x) >= gap)

const TREES: Record<Theme, { far: ModelId[]; side: ModelId[] }> = {
  // hồ dịch vụ: cây tán tròn trồng quanh bờ
  fee_pond: { far: ['tree_default', 'tree_oak', 'tree_fat'], side: ['tree_oak', 'tree_default'] },
  // bến sông làng: lũy tre là chính, xen dừa
  river: { far: ['crops_bambooStageB', 'crops_bambooStageB', 'tree_palmTall', 'crops_bambooStageB', 'crops_bambooStageB', 'tree_palmBend'], side: ['crops_bambooStageB', 'tree_palmBend', 'crops_bambooStageB', 'tree_palmTall'] },
  // hồ núi: thông
  mountain: { far: ['tree_pineTallA', 'tree_pineRoundA', 'tree_pineTallA'], side: ['tree_pineRoundA', 'tree_pineTallA'] },
}

const isBamboo = (m: ModelId) => m.startsWith('crops_bamboo')
const isPalm = (m: ModelId) => m.startsWith('tree_palm')

/**
 * Cảnh vật dựng bằng model cho một địa điểm. Máy yếu (low) ít cây, bỏ cỏ lặt vặt. Chỗ ngồi đổi một chút khúc bờ
 * trước mặt (doi đất, terrain.ts): lau trên doi đất đứng theo mặt đất, sen bị doi đất phủ thì bỏ.
 */
export function sceneryModels(theme: Theme, quality: Quality, seat: SeatKind = 'open'): Placement[] {
  const density = densityOf(quality)
  const base = baseLayout(theme, density)
  const rng = createRng(theme.length * 131 + 17)
  const out: Placement[] = []
  /** vật đứng theo mặt đất: độ cao = mặt đất (hoặc mặt nước) chỗ đặt + yOff */
  const yOff = new Map<Placement, number>()
  const onGround = (off = 0) => yOff.set(out.at(-1)!, off)
  /** nhóm đang đặt (báo lỗi trong audit.ts) và chỗ được đặt nếu khác mặc định của model */
  let tag = ''
  let cls: PlaceClass | undefined
  const put = (m: ModelId, x: number, y: number, z: number, h: number, sx = 1) => out.push({ m, x, y, z, ry: rng() * Math.PI * 2, h, sx, tint: 0.88 + rng() * 0.2, tag, ...(cls ? { cls } : {}) })
  const group = (t: string, c?: PlaceClass) => {
    tag = t
    cls = c
  }
  const n = (k: number) => Math.round(k * density)
  const full = quality !== 'low'
  const t = TREES[theme]

  // tre mọc thành bụi: thêm một khóm thấp hơn sát bên cho dày
  const tree = (m: ModelId, x: number, y: number, z: number, h: number, palm: number) => {
    put(m, x, y, z, isPalm(m) ? h * palm : h, isBamboo(m) ? 1.1 : 1)
    onGround()
    if (isBamboo(m)) {
      put(m, x + 0.7, y, z + 0.4, h * 0.75, 1.1)
      onGround()
    }
  }
  group('far trees')
  base.far.forEach((p, i) => tree(t.far[i % t.far.length]!, p.x, FAR_BANK_Y, p.z, p.h, 1.15))
  // cây hai bên: trên bờ hai bên hồ, gần mép nước (bến sông: trên bờ bên này, hai bên chỗ ngồi)
  group('side trees')
  base.side.forEach((p, i) => tree(t.side[i % t.side.length]!, p.x, 0, p.z, p.h, 1.2))

  // bụi cây sau lối đi của hàng xóm (không che họ, họ không đi xuyên bụi); cỏ lưa thưa trước chỗ ngồi
  group('far bushes')
  for (let i = 0; i < n(theme === 'mountain' ? 6 : 12); i++) put(i % 2 ? 'plant_bush' : 'plant_bushLarge', -44 + rng() * 88, FAR_BANK_Y, -30.8 - rng() * 1.2, 0.7 + rng() * 0.6)
  group('far grass')
  if (full) for (let i = 0; i < n(16); i++) put(i % 3 ? 'grass' : 'grass_large', -40 + rng() * 80, FAR_BANK_Y, -28.3 - rng() * 1.4, 0.25 + rng() * 0.2)

  if (theme === 'fee_pond') {
    // sen súng: đám cũ bên trái, thêm một đám sát bờ xa bên phải
    group('sen')
    base.lotus.forEach((p, i) => put(i % 3 ? 'lily_small' : 'lily_large', p.x, 0.04, p.z, i % 3 ? 0.1 : 0.32))
    for (let i = 0; i < n(6); i++) put(i % 3 ? 'lily_small' : 'lily_large', 5 + rng() * 5, 0.04, -22 - rng() * 4, i % 3 ? 0.1 : 0.32)
    group('stump')
    put('stump_old', 23, FAR_BANK_Y, -30.6, 0.5) // sau lối đi, không chắn đường hàng xóm
  }

  if (theme === 'river') {
    // lau sậy bờ sông (một khóm thay hai cọng cũ), chừa cầu tre bên phải
    group('river reeds', 'edge')
    base.reeds.forEach((p, i) => {
      if (i % 2 || (p.x > 4.5 && p.x < 7.6)) return
      put(i % 4 ? 'plant_flatTall' : 'grass_large', p.x, 0, p.z, p.h * 0.9, 0.45)
      onGround()
    })
    group('sen')
    for (let i = 0; i < n(8); i++) put(i % 3 ? 'lily_small' : 'lily_large', -5 - rng() * 4, 0.04, -3 - rng() * 5, i % 3 ? 0.1 : 0.3)
    for (let i = 0; i < n(4); i++) put('lily_small', 8.5 + rng() * 3, 0.04, -6 - rng() * 3, 0.1)
    group('log, stump')
    put('log', -12, FAR_BANK_Y, -30.8, 0.35) // sau lối đi
    put('stump_old', 18, FAR_BANK_Y, -30.6, 0.45)
    group('near grass')
    if (full) for (let i = 0; i < 6; i++) put(i % 2 ? 'grass_large' : 'grass', (i % 2 ? 1 : -1) * (3 + rng() * 3.5), NEAR_BANK_Y, 1.3 + rng() * 3, 0.3 + rng() * 0.15)
    // vài bụi tre non lẫn giữa lũy
    group('young bamboo')
    for (let i = 0; i < n(6); i++) put('crops_bambooStageA', -40 + rng() * 80, FAR_BANK_Y, -30.5 - rng() * 0.8, 1.4 + rng() * 0.8, 0.8)
  }

  if (theme === 'mountain') {
    // vách đá sau rừng thông, đá lởm chởm ven bờ
    // vách đá sau rừng thông: dãy mỏm đá cao chen nhau (model vách đá của bộ Kenney nhìn như khối hộp, nên không dùng)
    const crags = n(14)
    for (let i = 0; i < crags; i++) {
      const x = -54 + (i + 0.5) * (108 / crags) + (rng() - 0.5) * 5
      out.push({ m: 'rock_tallA', x, y: FAR_BANK_Y - 0.4, z: -38.5 - rng() * 2, ry: rng() * Math.PI * 2, h: 4 + rng() * 5, sx: 1.5 + rng() * 0.8, tint: 0.78 + rng() * 0.2, tag: 'cliff' })
    }
    // đá lởm chởm sát mép bờ xa, nửa trên bờ nửa dưới nước; chừa chỗ ngồi của hàng xóm và lối đi sau lưng họ
    group('far shore rocks', 'edge')
    for (let i = 0; i < n(10); i++) {
      const x = -17 + rng() * 34 // chỉ khúc bờ xa giáp mặt hồ (ngoài ra là bờ hai bên)
      const z = -28.1 - rng() * 0.5
      const h = i % 3 ? 0.35 + rng() * 0.5 : 0.3 + rng() * 0.3
      if (!clearOfNeighbours(x, 1.8)) {
        rng() // giữ nguyên dãy số ngẫu nhiên cho các vật sau
        rng()
        continue
      }
      put(i % 3 ? 'rock_smallA' : 'rock_largeA', x, 0, z, h)
      onGround(-0.1)
    }
    group('shore stones', 'edge')
    for (let i = 0; i < n(4); i++) {
      const s = i % 2 ? 1 : -1
      const off = rng()
      const z = -4 - rng() * 9
      put('stone_largeB', s * (Math.abs(waterSpan(theme, z)[s > 0 ? 1 : 0]) - 0.8 - off * 4), 0, z, 0.35 + rng() * 0.3)
      onGround(-0.15)
    }
    // mỏm đá ven bờ hai bên: chân dưới nước hoặc vùi trong bờ đá, tuỳ chỗ
    group('shore crags', 'edge')
    for (let i = 0; i < n(4); i++) {
      const s = i % 2 ? 1 : -1
      const off = rng()
      const z = -14 - rng() * 10
      put('rock_tallA', s * (Math.abs(waterSpan(theme, z)[s > 0 ? 1 : 0]) - 1 + off * 2.5), 0, z, 2 + rng() * 1.5)
      onGround(-0.2)
    }
    group('sen')
    for (let i = 0; i < n(5); i++) put('lily_small', -4.5 - rng() * 3, 0.04, -2.5 - rng() * 2.5, 0.1)
    group('log')
    put('log', 14, FAR_BANK_Y, -30.8, 0.35) // sau lối đi
    group('near rocks, grass')
    if (full) for (let i = 0; i < 6; i++) put(i % 2 ? 'rock_smallA' : 'grass', (i % 2 ? 1 : -1) * (3 + rng() * 3.5), NEAR_BANK_Y, 1.3 + rng() * 3, 0.3)
  }
  // quán nước ở bờ xa (scene3d/stall.ts): dọn cây, bụi, gốc cây trong vùng của quán
  const stall = stallFor(theme)
  const settled = settle(out, theme, seat, yOff)
  return stall ? settled.filter((p) => !inStallClear(stall, p.x, p.z, solidRadius(p))) : settled
}

/** Model của chỗ đang ngồi: cây che trên đầu, bãi lau trước mặt, đá quanh cống. Cọc tre chỗ nước sâu vẫn dựng bằng khối. */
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
    if (theme === 'mountain') return [p('tree_pineRoundA', -3.0, ground(-3, -2.6), -2.6, 5.9, 1.3, 0.4), p('tree_pineTallA', -4.6, ground(-4.6, -3.4), -3.4, 6, 1, 1.1)]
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

/** Cọc tre chỗ nước sâu: [x, z], cọc cao STAKE_H, tâm ở STAKE_Y (chân cắm dưới nước). */
export const STAKES: readonly (readonly [number, number])[] = [
  [-2.4, -4.5],
  [-2.1, -4.9],
  [2.8, -6],
]
export const STAKE_H = 1.4
export const STAKE_Y = 0.4
/** Cống nước (chỗ "inlet"): ống nằm ngang dọc trục x, miệng ống quay ra nước (phía +x), bọt trắng trước miệng. */
export const CULVERT = { x: -3.2, y: 0.25, z: -1.6, r: 0.35, len: 1.4, foamX: 1.1, foamR: 0.7 } as const
/** Cầu tre ở bến sông: các tấm ván nối nhau từ bờ ra (tấm đầu tiên ở z, tấm sau nối dần ra sông về -z). */
export const BRIDGE = { x: 6, y: 0.22, z: 0.7, planks: 4, step: 0.9, w: 1.4, d: 0.8 } as const // tấm đầu gác lên mép bờ gần
