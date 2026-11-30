/**
 * Bố cục cảnh vật 3D theo địa điểm: chỗ đặt cây, cỏ, sen, đá... Hàm thuần (không đụng three, không đụng DOM) để
 * test được: không gì chắn phao và dây, máy yếu ít model hơn.
 *
 * Trục: người câu ở gần gốc (0, 0, 2), mặt hồ trải về phía z âm, bờ xa là khối đất z -28..-40 (mặt đất cao 0.6),
 * bờ gần là khối z 1..5 (cao 0.2). Phao ở x 0.2, z = -khoảng quăng.
 */
import type { Quality } from '../../game/prefs'
import { createRng, type Rng } from '../../sim/rng'
import type { ModelId } from './models'

export type Theme = 'fee_pond' | 'river' | 'mountain'

/** Một model đặt trong cảnh. h: chiều cao muốn có (m); sx: hệ số co ngang so với co dọc; tint: độ sáng riêng (≈1). */
export type Placement = { m: ModelId; x: number; y: number; z: number; ry: number; h: number; sx: number; tint: number }

/** Mặt đất bờ xa và bờ gần (đỉnh khối đất trong Scenery). */
export const FAR_BANK_Y = 0.6
export const NEAR_BANK_Y = 0.2

export const densityOf = (q: Quality) => (q === 'low' ? 0.5 : q === 'medium' ? 1 : 1.6)

type Spot = { x: number; z: number; h: number }
function scatter(rng: Rng, n: number, f: (rng: Rng, i: number) => Spot) {
  return Array.from({ length: n }, (_, i) => f(rng, i))
}

/**
 * Bố cục gốc từ thời còn dựng bằng khối (giữ nguyên thứ tự gọi RNG để cây, núi, ô dù nằm đúng chỗ cũ).
 * far/side: cây bờ xa và hai bên; lotus: đám sen hồ dịch vụ; reeds: lau bờ sông; peaks: núi xa; umbrellas: ô dù bờ xa.
 */
export function baseLayout(theme: Theme, density: number) {
  const rng = createRng(theme.length * 977 + 3)
  return {
    far: scatter(rng, Math.round(26 * density), (r) => ({ x: (r() - 0.5) * 80, z: -31 - r() * 8, h: 3 + r() * 4 })),
    side: scatter(rng, Math.round(10 * density), (r, i) => ({ x: (i % 2 ? 1 : -1) * ((theme === 'river' ? 14 : 9) + r() * 10), z: -6 - r() * 22, h: 2.5 + r() * 3 })),
    lotus: scatter(rng, theme === 'fee_pond' ? 14 : 0, (r) => ({ x: -8 + r() * 5, z: -6 - r() * 8, h: 0.4 + r() * 0.4 })),
    reeds: scatter(rng, theme === 'river' ? Math.round(30 * density) : 0, (r, i) => ({ x: (i % 2 ? 1 : -1) * (4 + r() * 8), z: -1.5 - r() * 3, h: 0.6 + r() * 0.7 })),
    peaks: scatter(rng, theme === 'mountain' ? 7 : 0, (r, i) => ({ x: -70 + i * 22 + r() * 8, z: -60 - r() * 20, h: 25 + r() * 25 })),
    umbrellas: scatter(rng, theme === 'fee_pond' ? 6 : 0, (r, i) => ({ x: -20 + i * 8 + r(), z: -27.5, h: 2 })),
  }
}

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

/** Cảnh vật dựng bằng model cho một địa điểm. Máy yếu (low) ít cây, bỏ cỏ lặt vặt. */
export function sceneryModels(theme: Theme, quality: Quality): Placement[] {
  const density = densityOf(quality)
  const base = baseLayout(theme, density)
  const rng = createRng(theme.length * 131 + 17)
  const out: Placement[] = []
  const put = (m: ModelId, x: number, y: number, z: number, h: number, sx = 1) => out.push({ m, x, y, z, ry: rng() * Math.PI * 2, h, sx, tint: 0.88 + rng() * 0.2 })
  const n = (k: number) => Math.round(k * density)
  const full = quality !== 'low'
  const t = TREES[theme]

  // tre mọc thành bụi: thêm một khóm thấp hơn sát bên cho dày
  const tree = (m: ModelId, x: number, y: number, z: number, h: number, palm: number) => {
    put(m, x, y, z, isPalm(m) ? h * palm : h, isBamboo(m) ? 1.1 : 1)
    if (isBamboo(m)) put(m, x + 0.7, y, z + 0.4, h * 0.75, 1.1)
  }
  base.far.forEach((p, i) => tree(t.far[i % t.far.length]!, p.x, FAR_BANK_Y, p.z, p.h, 1.15))
  // cây hai bên mọc sát mép nước
  base.side.forEach((p, i) => tree(t.side[i % t.side.length]!, p.x, 0, p.z, p.h, 1.2))

  // bụi cây, cỏ dọc bờ xa (sau lưng hàng xóm và ô dù, không che họ)
  for (let i = 0; i < n(theme === 'mountain' ? 6 : 12); i++) put(i % 2 ? 'plant_bush' : 'plant_bushLarge', -44 + rng() * 88, FAR_BANK_Y, -29.8 - rng() * 1.2, 0.7 + rng() * 0.6)
  if (full) for (let i = 0; i < n(16); i++) put(i % 3 ? 'grass' : 'grass_large', -40 + rng() * 80, FAR_BANK_Y, -28.3 - rng() * 1.4, 0.25 + rng() * 0.2)

  if (theme === 'fee_pond') {
    // sen súng: đám cũ bên trái, thêm một đám sát bờ xa bên phải
    base.lotus.forEach((p, i) => put(i % 3 ? 'lily_small' : 'lily_large', p.x, 0.04, p.z, i % 3 ? 0.1 : 0.32))
    for (let i = 0; i < n(6); i++) put(i % 3 ? 'lily_small' : 'lily_large', 5 + rng() * 5, 0.04, -22 - rng() * 4, i % 3 ? 0.1 : 0.32)
    put('stump_old', 23, FAR_BANK_Y, -29.6, 0.5)
  }

  if (theme === 'river') {
    // lau sậy bờ sông (một khóm thay hai cọng cũ), chừa cầu tre bên phải
    base.reeds.forEach((p, i) => {
      if (i % 2 || (p.x > 4.5 && p.x < 7.6)) return
      put(i % 4 ? 'plant_flatTall' : 'grass_large', p.x, 0, p.z, p.h * 0.9, 0.45)
    })
    for (let i = 0; i < n(8); i++) put(i % 3 ? 'lily_small' : 'lily_large', -5 - rng() * 4, 0.04, -3 - rng() * 5, i % 3 ? 0.1 : 0.3)
    for (let i = 0; i < n(4); i++) put('lily_small', 8.5 + rng() * 3, 0.04, -6 - rng() * 3, 0.1)
    put('log', -12, FAR_BANK_Y, -29.4, 0.35)
    put('stump_old', 18, FAR_BANK_Y, -29.5, 0.45)
    if (full) for (let i = 0; i < 6; i++) put(i % 2 ? 'grass_large' : 'grass', (i % 2 ? 1 : -1) * (3 + rng() * 3.5), NEAR_BANK_Y, 1.3 + rng() * 3, 0.3 + rng() * 0.15)
    // vài bụi tre non lẫn giữa lũy
    for (let i = 0; i < n(6); i++) put('crops_bambooStageA', -40 + rng() * 80, FAR_BANK_Y, -29.6 - rng(), 1.4 + rng() * 0.8, 0.8)
  }

  if (theme === 'mountain') {
    // vách đá sau rừng thông, đá lởm chởm ven bờ
    // vách đá sau rừng thông: dãy mỏm đá cao chen nhau (model vách đá của bộ Kenney nhìn như khối hộp, nên không dùng)
    const crags = n(14)
    for (let i = 0; i < crags; i++) {
      const x = -54 + (i + 0.5) * (108 / crags) + (rng() - 0.5) * 5
      out.push({ m: 'rock_tallA', x, y: FAR_BANK_Y - 0.4, z: -38.5 - rng() * 2, ry: rng() * Math.PI * 2, h: 4 + rng() * 5, sx: 1.5 + rng() * 0.8, tint: 0.78 + rng() * 0.2 })
    }
    for (let i = 0; i < n(10); i++) put(i % 3 ? 'rock_smallA' : 'rock_largeA', -40 + rng() * 80, FAR_BANK_Y - 0.1, -28.3 - rng() * 1.2, 0.4 + rng() * 0.6)
    for (let i = 0; i < n(4); i++) put('stone_largeB', (i % 2 ? 1 : -1) * (6.5 + rng() * 4), -0.15, -4 - rng() * 9, 0.35 + rng() * 0.3)
    for (let i = 0; i < n(4); i++) put('rock_tallA', (i % 2 ? 1 : -1) * (10 + rng() * 4), -0.2, -14 - rng() * 10, 2 + rng() * 1.5)
    for (let i = 0; i < n(5); i++) put('lily_small', -4.5 - rng() * 3, 0.04, -2.5 - rng() * 2.5, 0.1)
    put('log', 14, FAR_BANK_Y, -29.2, 0.35)
    if (full) for (let i = 0; i < 6; i++) put(i % 2 ? 'rock_smallA' : 'grass', (i % 2 ? 1 : -1) * (3 + rng() * 3.5), NEAR_BANK_Y, 1.3 + rng() * 3, 0.3)
  }
  return out
}

/** Model của chỗ đang ngồi: cây che trên đầu, bãi lau trước mặt, đá quanh cống. Cọc tre chỗ nước sâu vẫn dựng bằng khối. */
export function seatModels(kind: string, theme: Theme): Placement[] {
  const rng = createRng(77)
  const p = (m: ModelId, x: number, y: number, z: number, h: number, sx = 1, ry = 0): Placement => ({ m, x, y, z, ry, h, sx, tint: 1 })
  if (kind === 'shade') {
    if (theme === 'river') return [p('crops_bambooStageB', -2.6, 0, -0.6, 6.2, 0.9, 0.3), p('crops_bambooStageB', -3.6, 0, -1.8, 5.4, 0.85, 1.4), p('crops_bambooStageB', -2.2, 0, -2.6, 5.8, 0.8, 2.5), p('crops_bambooStageA', -1.7, 0, -0.9, 2.2, 0.9, 0.8)]
    if (theme === 'mountain') return [p('tree_pineRoundA', -3.0, -0.4, -2.6, 6.5, 1.3, 0.4), p('tree_pineTallA', -4.6, 0, -3.4, 6, 1, 1.1)]
    // gốc cây lún dưới mép nước để tán xoè ngang tầm mắt, che trên đầu như cây si cũ
    return [p('tree_oak', -3.3, -1.4, -1.9, 5.4, 1.45, 0.6)]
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
  if (kind === 'inlet') return [p('rock_smallA', -2.4, -0.05, -1.0, 0.22, 1, 0.5), p('rock_smallA', -4.0, -0.05, -1.1, 0.2, 1, 2), p('rock_smallA', -2.5, -0.08, -2.2, 0.2, 1, 1)]
  return []
}
