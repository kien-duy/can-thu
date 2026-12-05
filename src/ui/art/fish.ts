/**
 * Hình cá vẽ theo tham số (thuần, không React): mỗi loài một bộ số đo dáng thân, vây, màu, hoa văn.
 * Thân cá là các tam giác low-poly giữa đường lưng, đường giữa thân và đường bụng, hợp với cảnh 3D của game.
 * Hệ toạ độ: viewBox 0 0 200 100, đầu bên trái, đường giữa thân y = 50.
 */

export type Tail = 'fork' | 'round' | 'square' | 'notch'
export type Pattern = 'bars' | 'scales' | 'dots' | 'spots' | 'tailspot' | 'redbelly'

export interface FishSpec {
  /** x của mõm, x của cuống đuôi, x chỗ thân cao nhất */
  nose: number
  ped: number
  peak: number
  /** nửa chiều cao thân phía lưng, phía bụng, ở cuống đuôi */
  top: number
  bot: number
  pedH: number
  /** mõm lệch khỏi đường giữa (âm = miệng hếch lên) */
  mouthY?: number
  /** độ dốc trán: 1 = trán gồ, 0,3 = đầu dẹt (cá da trơn) */
  brow?: number
  tail: Tail
  tailLen: number
  tailH: number
  /** vây lưng: x đầu, x cuối, cao; spiny = vây gai răng cưa */
  dorsal: [number, number, number, ('spiny' | 'tri' | 'long')?]
  anal?: [number, number, number, ('spiny' | 'tri' | 'long')?]
  /** vây mỡ (cá da trơn, chim trắng): x đầu, x cuối, cao */
  adipose?: [number, number, number]
  /** độ dài râu (0 = không râu) */
  barbels?: number
  back: string
  belly: string
  fin: string
  eye?: number
  /** mắt lệch so với mặc định (mè: mắt thấp, nằm dưới đường giữa) */
  eyeDy?: number
  /** khoảng cách từ mõm tới mép nắp mang (đầu to thì dài) */
  gill?: number
  redEye?: boolean
  pattern?: Pattern[]
}

const base = { mouthY: 2, brow: 0.7, eye: 3.5, eyeDy: 0, gill: 30, barbels: 0 }

/** Số đo từng loài trong content/species.json. Loài lạ (nội dung thêm sau) dùng dáng mặc định. */
export const FISH: Record<string, FishSpec> = {
  ro_phi_den: { nose: 16, ped: 146, peak: 72, top: 30, bot: 26, pedH: 11, tail: 'square', tailLen: 28, tailH: 22, dorsal: [46, 140, 13, 'spiny'], anal: [116, 142, 12, 'spiny'], back: '#3e4b44', belly: '#93a091', fin: '#56645a', eye: 4, pattern: ['bars'] },
  dieu_hong: { nose: 16, ped: 146, peak: 72, top: 31, bot: 27, pedH: 11, tail: 'square', tailLen: 28, tailH: 22, dorsal: [46, 140, 13, 'spiny'], anal: [116, 142, 12, 'spiny'], back: '#cf4f38', belly: '#f6b59b', fin: '#e2744f', eye: 4, pattern: ['scales'] },
  chep: { nose: 10, ped: 150, peak: 66, top: 27, bot: 22, pedH: 9, mouthY: 5, brow: 0.6, tail: 'fork', tailLen: 34, tailH: 22, dorsal: [60, 128, 14, 'long'], anal: [124, 142, 10], barbels: 10, back: '#6e5526', belly: '#e2bf63', fin: '#b0602c', eye: 3, pattern: ['scales'] },
  diec: { nose: 18, ped: 146, peak: 70, top: 32, bot: 28, pedH: 10, tail: 'fork', tailLen: 30, tailH: 22, dorsal: [62, 124, 14, 'long'], anal: [122, 140, 10], back: '#66757b', belly: '#e4e9eb', fin: '#8e999d', eye: 4, pattern: ['scales'] },
  tram_co: { nose: 6, ped: 154, peak: 60, top: 19, bot: 17, pedH: 8, brow: 0.55, tail: 'fork', tailLen: 34, tailH: 18, dorsal: [78, 100, 15], anal: [124, 140, 9], back: '#55613a', belly: '#d6cf98', fin: '#7a7548', eye: 3, gill: 26, pattern: ['scales'] },
  me_hoa: { nose: 8, ped: 152, peak: 72, top: 24, bot: 23, pedH: 9, mouthY: -7, brow: 0.6, tail: 'fork', tailLen: 34, tailH: 20, dorsal: [86, 104, 13], anal: [116, 142, 10], back: '#5b5049', belly: '#cfc6ba', fin: '#6f645b', eye: 3.5, eyeDy: 12, gill: 48, pattern: ['spots'] },
  troi: { nose: 12, ped: 150, peak: 66, top: 22, bot: 19, pedH: 8, mouthY: 3, tail: 'fork', tailLen: 36, tailH: 22, dorsal: [62, 86, 19], anal: [122, 138, 9], back: '#516776', belly: '#d5dee2', fin: '#8496a2', eye: 3.5, pattern: ['dots'] },
  chim_trang: { nose: 20, ped: 140, peak: 76, top: 35, bot: 34, pedH: 11, mouthY: 6, brow: 0.95, tail: 'notch', tailLen: 30, tailH: 24, dorsal: [72, 94, 12], anal: [106, 138, 11, 'long'], adipose: [126, 134, 6], back: '#7d8a90', belly: '#e6eaec', fin: '#e0663a', eye: 5, gill: 34, pattern: ['redbelly'] },
  muong: { nose: 10, ped: 152, peak: 70, top: 15, bot: 17, pedH: 6, mouthY: -4, brow: 0.5, tail: 'fork', tailLen: 34, tailH: 18, dorsal: [90, 104, 12], anal: [110, 140, 8, 'long'], back: '#6a8590', belly: '#f0f3f4', fin: '#a6b4ba', eye: 4, gill: 24 },
  ro_dong: { nose: 14, ped: 146, peak: 66, top: 25, bot: 23, pedH: 12, tail: 'round', tailLen: 26, tailH: 18, dorsal: [44, 140, 10, 'spiny'], anal: [94, 142, 10, 'spiny'], back: '#585a2a', belly: '#bcae6a', fin: '#6d6834', eye: 4, pattern: ['scales', 'tailspot'] },
  chay_mat_do: { nose: 10, ped: 152, peak: 64, top: 18, bot: 16, pedH: 7, tail: 'fork', tailLen: 34, tailH: 19, dorsal: [76, 96, 14], anal: [124, 140, 8], back: '#66765d', belly: '#e3e0c8', fin: '#8f8f6a', eye: 3.5, redEye: true, gill: 26, pattern: ['scales'] },
  nganh: { nose: 10, ped: 150, peak: 60, top: 17, bot: 15, pedH: 6, mouthY: 3, brow: 0.3, tail: 'fork', tailLen: 32, tailH: 18, dorsal: [50, 64, 20], anal: [110, 138, 8, 'long'], adipose: [116, 132, 7], barbels: 22, back: '#6e6a4f', belly: '#ddd5b0', fin: '#8a8460', eye: 3, gill: 28 },
  lang: { nose: 6, ped: 154, peak: 56, top: 16, bot: 14, pedH: 6, mouthY: 2, brow: 0.25, tail: 'fork', tailLen: 34, tailH: 18, dorsal: [46, 60, 16], anal: [118, 142, 8, 'long'], adipose: [96, 140, 6], barbels: 36, back: '#585c5a', belly: '#c9ccc4', fin: '#6e706b', eye: 3, gill: 30 },
  tram_den: { nose: 6, ped: 154, peak: 62, top: 21, bot: 19, pedH: 9, brow: 0.6, tail: 'fork', tailLen: 34, tailH: 19, dorsal: [78, 100, 15], anal: [124, 140, 9], back: '#1f2528', belly: '#5d666a', fin: '#2c3236', eye: 3, gill: 26, pattern: ['scales'] },
  me_trang: { nose: 10, ped: 152, peak: 72, top: 24, bot: 25, pedH: 8, mouthY: -5, tail: 'fork', tailLen: 36, tailH: 21, dorsal: [88, 102, 12], anal: [112, 142, 10, 'long'], back: '#768a93', belly: '#eef1f2', fin: '#a3b0b6', eye: 3.5, eyeDy: 9, gill: 38 },
  // loài hiếm, rất hiếm, huyền thoại (chưa có ảnh: Sổ tay và thẻ "Câu được!" vẽ bằng hình này, xem photos.ts PENDING_PHOTOS)
  loc: { nose: 6, ped: 156, peak: 60, top: 15, bot: 15, pedH: 9, brow: 0.35, tail: 'round', tailLen: 28, tailH: 16, dorsal: [40, 150, 9, 'long'], anal: [86, 150, 8, 'long'], back: '#3a3f2e', belly: '#c9c4a8', fin: '#4a4c3a', eye: 3, gill: 30, pattern: ['spots'] },
  tre: { nose: 6, ped: 154, peak: 50, top: 14, bot: 13, pedH: 6, brow: 0.25, tail: 'round', tailLen: 22, tailH: 12, dorsal: [50, 150, 8, 'long'], anal: [94, 150, 7, 'long'], barbels: 30, back: '#4a4038', belly: '#cbbfae', fin: '#544a40', eye: 2.5, gill: 26, pattern: ['dots'] },
  chep_koi: { nose: 10, ped: 150, peak: 66, top: 26, bot: 22, pedH: 9, mouthY: 5, brow: 0.6, tail: 'fork', tailLen: 34, tailH: 22, dorsal: [60, 128, 14, 'long'], anal: [124, 142, 10], barbels: 10, back: '#d9572c', belly: '#f5efe6', fin: '#e98a52', eye: 3, pattern: ['spots'] },
  ro_phi_bach_tang: { nose: 16, ped: 146, peak: 72, top: 29, bot: 26, pedH: 11, tail: 'square', tailLen: 28, tailH: 22, dorsal: [46, 140, 13, 'spiny'], anal: [116, 142, 12, 'spiny'], back: '#f1d6cf', belly: '#fbeee9', fin: '#f0c4b8', eye: 4, redEye: true, pattern: ['scales'] },
  chinh_hoa: { nose: 4, ped: 166, peak: 60, top: 9, bot: 9, pedH: 6, brow: 0.3, tail: 'round', tailLen: 26, tailH: 9, dorsal: [70, 164, 6, 'long'], anal: [96, 164, 6, 'long'], back: '#5a5a34', belly: '#d8d2a8', fin: '#6a6840', eye: 2.5, gill: 18, pattern: ['spots'] },
  bong: { nose: 10, ped: 150, peak: 64, top: 22, bot: 18, pedH: 8, tail: 'fork', tailLen: 34, tailH: 21, dorsal: [64, 90, 18, 'spiny'], anal: [122, 140, 9], barbels: 8, back: '#5d6b4a', belly: '#e4dcc0', fin: '#8a7a52', eye: 3.5, pattern: ['scales'] },
  lang_cham: { nose: 6, ped: 154, peak: 58, top: 17, bot: 14, pedH: 6, mouthY: 2, brow: 0.28, tail: 'fork', tailLen: 34, tailH: 19, dorsal: [46, 60, 17], anal: [118, 142, 8, 'long'], adipose: [96, 140, 6], barbels: 40, back: '#6a7074', belly: '#d6d8d4', fin: '#7a8084', eye: 3, gill: 30, pattern: ['dots'] },
  anh_vu: { nose: 12, ped: 150, peak: 62, top: 20, bot: 17, pedH: 8, mouthY: 6, brow: 0.8, tail: 'fork', tailLen: 34, tailH: 20, dorsal: [56, 96, 16, 'long'], anal: [122, 140, 9], back: '#3d4a46', belly: '#b9c0b4', fin: '#4e5a54', eye: 3, pattern: ['scales'] },
  chien: { nose: 4, ped: 150, peak: 46, top: 17, bot: 12, pedH: 6, mouthY: 3, brow: 0.2, tail: 'fork', tailLen: 38, tailH: 22, dorsal: [44, 58, 22], anal: [116, 134, 9], adipose: [110, 134, 5], barbels: 26, back: '#8a6c3a', belly: '#d8c49a', fin: '#6e5430', eye: 2.5, gill: 34, pattern: ['spots'] },
  hoi_van: { nose: 10, ped: 150, peak: 64, top: 19, bot: 17, pedH: 8, tail: 'square', tailLen: 28, tailH: 18, dorsal: [66, 90, 14], anal: [116, 134, 10], adipose: [124, 132, 5], back: '#5d6e58', belly: '#efe8e0', fin: '#8c8a72', eye: 3.5, pattern: ['dots'] },
  chep_kinh: { nose: 10, ped: 150, peak: 64, top: 29, bot: 23, pedH: 9, mouthY: 5, brow: 0.65, tail: 'fork', tailLen: 34, tailH: 23, dorsal: [58, 128, 15, 'long'], anal: [124, 142, 10], barbels: 10, back: '#6f6436', belly: '#dfcf8c', fin: '#9a7236', eye: 3, pattern: ['spots'] },
  // cá săn mồi, cá tầng lửng thêm 2026-12-03 (chưa có ảnh)
  hong_vy: { nose: 2, ped: 152, peak: 50, top: 19, bot: 15, pedH: 7, mouthY: 2, brow: 0.15, tail: 'fork', tailLen: 32, tailH: 20, dorsal: [52, 70, 18], anal: [116, 136, 10], adipose: [112, 136, 6], barbels: 30, back: '#2f3336', belly: '#f2efe8', fin: '#e0502e', eye: 2.5, gill: 40, pattern: ['dots'] },
  tra: { nose: 6, ped: 152, peak: 58, top: 17, bot: 17, pedH: 7, mouthY: 2, brow: 0.35, tail: 'fork', tailLen: 36, tailH: 21, dorsal: [56, 70, 18], anal: [104, 140, 9, 'long'], adipose: [124, 134, 5], barbels: 8, back: '#4e5a62', belly: '#e8ecee', fin: '#7a868c', eye: 4, gill: 30 },
  me_vinh: { nose: 14, ped: 146, peak: 70, top: 31, bot: 26, pedH: 9, mouthY: 2, brow: 0.8, tail: 'fork', tailLen: 32, tailH: 22, dorsal: [66, 92, 18], anal: [116, 136, 10], back: '#8c8a5c', belly: '#f1ecd4', fin: '#c8a64a', eye: 4.5, pattern: ['scales'] },
  tai_tuong: { nose: 14, ped: 146, peak: 74, top: 33, bot: 31, pedH: 12, mouthY: 2, brow: 1, tail: 'round', tailLen: 26, tailH: 22, dorsal: [62, 140, 10, 'long'], anal: [84, 142, 12, 'long'], back: '#6a6656', belly: '#d8d2bc', fin: '#7c7664', eye: 4, gill: 30, pattern: ['scales'] },
  tam: { nose: 2, ped: 156, peak: 60, top: 14, bot: 11, pedH: 5, mouthY: 6, brow: 0.15, tail: 'fork', tailLen: 34, tailH: 20, dorsal: [118, 132, 12], anal: [124, 138, 9], barbels: 10, back: '#4c5458', belly: '#e2e4de', fin: '#5c6468', eye: 2.5, gill: 34, pattern: ['dots'] },
  // Sông Amazon (2026-12-04): dáng tạm vẽ theo tham số tới khi có ảnh thật (src/ui/art/photos.test.ts PENDING_PHOTOS)
  hai_tuong: { nose: 4, ped: 150, peak: 60, top: 17, bot: 15, pedH: 9, mouthY: -2, brow: 0.3, tail: 'round', tailLen: 26, tailH: 18, dorsal: [112, 146, 12, 'long'], anal: [114, 146, 12, 'long'], back: '#3d4a3c', belly: '#c9b48a', fin: '#a8402e', eye: 3, gill: 30, pattern: ['scales'] },
  piraiba: { nose: 2, ped: 152, peak: 48, top: 18, bot: 14, pedH: 6, mouthY: 3, brow: 0.15, tail: 'fork', tailLen: 36, tailH: 22, dorsal: [50, 66, 20], anal: [114, 136, 9], adipose: [114, 138, 6], barbels: 44, back: '#5d6468', belly: '#e8e6df', fin: '#6c7276', eye: 2, gill: 36 },
  ngan_long: { nose: 4, ped: 156, peak: 64, top: 16, bot: 20, pedH: 6, mouthY: -8, brow: 0.2, tail: 'round', tailLen: 24, tailH: 14, dorsal: [100, 152, 10, 'long'], anal: [80, 152, 12, 'long'], barbels: 6, back: '#8a9a9c', belly: '#eef0ec', fin: '#9aa69e', eye: 4, gill: 30, pattern: ['scales'] },
  hoang_de: { nose: 10, ped: 148, peak: 66, top: 26, bot: 22, pedH: 10, mouthY: 3, brow: 0.6, tail: 'round', tailLen: 28, tailH: 22, dorsal: [50, 140, 14, 'spiny'], anal: [112, 140, 11], back: '#5f6b2e', belly: '#e8c45a', fin: '#d0602c', eye: 4, gill: 36, redEye: true, pattern: ['bars', 'tailspot'] },
  piranha: { nose: 18, ped: 144, peak: 74, top: 34, bot: 36, pedH: 9, mouthY: 8, brow: 0.9, tail: 'notch', tailLen: 26, tailH: 22, dorsal: [74, 94, 14], anal: [104, 138, 10, 'long'], adipose: [124, 132, 5], back: '#5c666a', belly: '#d84a30', fin: '#3e4548', eye: 4.5, gill: 34, redEye: true, pattern: ['redbelly', 'dots'] },
  ma_ca_rong: { nose: 6, ped: 154, peak: 66, top: 20, bot: 18, pedH: 7, mouthY: 4, brow: 0.35, tail: 'fork', tailLen: 36, tailH: 22, dorsal: [86, 102, 16], anal: [112, 144, 10, 'long'], adipose: [134, 140, 5], back: '#7c8c94', belly: '#eef2f2', fin: '#b8c0b8', eye: 4, gill: 30, pattern: ['tailspot'] },
  tambaqui: { nose: 16, ped: 142, peak: 72, top: 34, bot: 30, pedH: 11, mouthY: 4, brow: 0.85, tail: 'notch', tailLen: 30, tailH: 24, dorsal: [70, 96, 14], anal: [108, 138, 10, 'long'], adipose: [124, 132, 6], back: '#3a3c34', belly: '#c8b46a', fin: '#2e302a', eye: 3.5, gill: 34 },
  // đuối: hình bên này vẽ nghiêng, nên vẽ cái đĩa tròn dẹt (thân cao, mõm và cuống ngắn) với đuôi roi dài mảnh, mắt nằm trên lưng
  duoi_motoro: { nose: 30, ped: 128, peak: 79, top: 38, bot: 38, pedH: 3, mouthY: 0, brow: 1, tail: 'notch', tailLen: 60, tailH: 4, dorsal: [130, 136, 3], back: '#6a5034', belly: '#e8dcc4', fin: '#5a4430', eye: 3, eyeDy: -12, gill: 20, pattern: ['spots'] },
  // thêm 2026-12-05 (chưa có ảnh): ba loài trê khổng lồ Amazon và cá rô sông Nile (ngoại lai)
  jau: { nose: 2, ped: 150, peak: 50, top: 20, bot: 16, pedH: 9, mouthY: 2, brow: 0.12, tail: 'round', tailLen: 26, tailH: 18, dorsal: [50, 64, 16], anal: [112, 138, 10], adipose: [104, 138, 7], barbels: 34, back: '#6a5a3e', belly: '#d8ccae', fin: '#5e5036', eye: 2, gill: 38, pattern: ['spots'] },
  dourada: { nose: 4, ped: 154, peak: 52, top: 16, bot: 14, pedH: 6, mouthY: 2, brow: 0.2, tail: 'fork', tailLen: 38, tailH: 24, dorsal: [52, 66, 20], anal: [114, 136, 9], adipose: [116, 138, 6], barbels: 30, back: '#a89660', belly: '#efe6c8', fin: '#8a7a4c', eye: 2.5, gill: 34 },
  surubim: { nose: 2, ped: 156, peak: 54, top: 14, bot: 12, pedH: 6, mouthY: 2, brow: 0.1, tail: 'fork', tailLen: 34, tailH: 20, dorsal: [56, 70, 16], anal: [116, 138, 8], adipose: [118, 138, 5], barbels: 40, back: '#5a5e56', belly: '#f0eee6', fin: '#6a6c62', eye: 2.5, gill: 32, pattern: ['bars', 'dots'] },
  ro_song_nile: { nose: 12, ped: 148, peak: 64, top: 27, bot: 22, pedH: 11, mouthY: 4, brow: 0.7, tail: 'round', tailLen: 28, tailH: 22, dorsal: [48, 132, 16, 'spiny'], anal: [112, 138, 11], back: '#7a8a82', belly: '#e8ece4', fin: '#8e9a90', eye: 4.5, gill: 36, pattern: ['scales'] },
}

const FALLBACK: FishSpec = { nose: 12, ped: 150, peak: 66, top: 22, bot: 20, pedH: 8, tail: 'fork', tailLen: 34, tailH: 20, dorsal: [70, 96, 14], anal: [122, 140, 9], back: '#5b6b70', belly: '#d8dfe1', fin: '#86969c' }

export const fishSpec = (id: string): Required<Omit<FishSpec, 'anal' | 'adipose' | 'pattern' | 'redEye'>> & FishSpec => ({ ...base, ...(FISH[id] ?? FALLBACK) })

type Pt = [number, number]

function cubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]
}

/** Đường lưng (sign = -1) hoặc đường bụng (sign = 1): hai đoạn Bézier mõm → chỗ cao nhất → cuống đuôi, lấy mẫu dày. */
function outline(s: ReturnType<typeof fishSpec>, sign: 1 | -1): Pt[] {
  const h = sign < 0 ? s.top : s.bot
  const n: Pt = [s.nose, 50 + s.mouthY]
  const pk: Pt = [s.peak, 50 + sign * h]
  const pd: Pt = [s.ped, 50 + sign * s.pedH]
  const brow = sign < 0 ? s.brow : 0.6
  const out: Pt[] = []
  for (let i = 0; i <= 24; i++) out.push(cubic(n, [s.nose + 1, n[1] + sign * h * brow], [s.peak - (s.peak - s.nose) * 0.45, pk[1]], pk, i / 24))
  for (let i = 1; i <= 24; i++) out.push(cubic(pk, [s.peak + (s.ped - s.peak) * 0.4, pk[1]], [s.ped - (s.ped - s.peak) * 0.3, pd[1]], pd, i / 24))
  return out
}

function yAt(pts: Pt[], x: number): number {
  if (x <= pts[0]![0]) return pts[0]![1]
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i]!
    const [x0, y0] = pts[i - 1]!
    if (x <= x1) return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
  }
  return pts[pts.length - 1]![1]
}

/** Trộn màu hex với trắng (amt > 0) hoặc đen (amt < 0). */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt)))
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

const pts = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

export interface Poly {
  points: string
  fill: string
  opacity?: number
}

export interface FishDrawing {
  /** viền thân (để cắt hoa văn và vẽ bóng) */
  body: string
  /** vây và đuôi (vẽ dưới thân) */
  fins: Poly[]
  /** mảng low-poly của thân */
  facets: Poly[]
  /** hoa văn (cắt theo thân) */
  marks: { kind: 'poly'; p: Poly }[] | { kind: 'circle'; cx: number; cy: number; r: number; fill: string; opacity: number }[]
  pectoral: Poly
  eye: { cx: number; cy: number; r: number; ring: string }
  gill: string
  barbels: string[]
  /** màu nét vảy, râu, nắp mang */
  line: string
}

function fin(spec: [number, number, number, ('spiny' | 'tri' | 'long')?], edge: Pt[], sign: 1 | -1): Pt[] {
  const [x0, x1, h, kind = 'tri'] = spec
  const y = (x: number) => yAt(edge, x) - sign * 2
  if (kind === 'spiny') {
    const out: Pt[] = [[x0, y(x0)]]
    const n = Math.max(4, Math.round((x1 - x0) / 9))
    for (let i = 0; i < n; i++) {
      const xa = x0 + ((x1 - x0) * (i + 0.5)) / n
      const xb = x0 + ((x1 - x0) * (i + 1)) / n
      const rise = i < n * 0.6 ? 1 : 1.25
      out.push([xa, y(xa) + sign * h * rise], [xb, y(xb) + sign * h * rise * 0.72])
    }
    out.push([x1, y(x1)])
    return out
  }
  if (kind === 'long') return [[x0, y(x0)], [x0 + 6, y(x0) + sign * h], [x0 + (x1 - x0) * 0.6, y(x0 + (x1 - x0) * 0.6) + sign * h * 0.55], [x1 + 4, y(x1) + sign * h * 0.4], [x1, y(x1)]]
  return [[x0, y(x0)], [x0 + (x1 - x0) * 0.35, y(x0) + sign * h], [x1 + (x1 - x0) * 0.25, y(x1) + sign * h * 0.35], [x1, y(x1)]]
}

/** Toàn bộ hình học của một con cá (thuần, tất định): component SVG chỉ việc vẽ. */
export function drawFish(id: string): FishDrawing {
  const s = fishSpec(id)
  const top = outline(s, -1)
  const bot = outline(s, 1)
  const body = pts([...top, ...[...bot].reverse()])
  const fins: Poly[] = []
  const finC = s.fin
  fins.push({ points: pts(fin(s.dorsal, top, -1)), fill: finC })
  if (s.anal) fins.push({ points: pts(fin(s.anal, bot, 1)), fill: finC })
  if (s.adipose) {
    const [a0, a1, ah] = s.adipose
    const y = (x: number) => yAt(top, x) + 2
    fins.push({ points: pts([[a0, y(a0)], [a0 + (a1 - a0) * 0.3, y(a0) - ah], [a1, y(a1) - ah * 0.7], [a1 + 3, y(a1)]]), fill: shade(finC, -0.1) })
  }
  // vây bụng
  const vx = s.nose + (s.peak - s.nose) * 1.15
  fins.push({ points: pts([[vx, yAt(bot, vx) - 2], [vx + 8, yAt(bot, vx) + 9], [vx + 14, yAt(bot, vx + 14) - 1]]), fill: shade(finC, -0.08) })
  // đuôi
  const P = s.ped - 3
  const L = s.tailLen
  const H = s.tailH
  let tail: Pt[]
  if (s.tail === 'fork') tail = [[P, 50 - s.pedH], [P + L, 50 - H], [P + L * 0.5, 50], [P + L, 50 + H], [P, 50 + s.pedH]]
  else if (s.tail === 'round') tail = [[P, 50 - s.pedH], [P + L * 0.6, 50 - H], [P + L, 50 - H * 0.45], [P + L, 50 + H * 0.45], [P + L * 0.6, 50 + H], [P, 50 + s.pedH]]
  else if (s.tail === 'notch') tail = [[P, 50 - s.pedH], [P + L, 50 - H], [P + L * 0.8, 50], [P + L, 50 + H], [P, 50 + s.pedH]]
  else tail = [[P, 50 - s.pedH], [P + L, 50 - H], [P + L * 1.04, 50], [P + L, 50 + H], [P, 50 + s.pedH]]
  fins.push({ points: pts(tail.slice(0, 3).concat([[P, 50]])), fill: shade(finC, -0.12) })
  fins.push({ points: pts([[P, 50] as Pt].concat(tail.slice(2))), fill: finC })

  // mảng low-poly: 8 cột từ mõm tới cuống đuôi; đường giữa thân hơi cao hơn tâm (đường bên)
  const facets: Poly[] = []
  const cols = 8
  // cột đầu và cuối lố ra ngoài, đỉnh trên/dưới đẩy ra khỏi viền: phần thừa bị cắt theo thân, không hở mép cong
  const xs = Array.from({ length: cols + 1 }, (_, i) => (i === 0 ? s.nose - 4 : i === cols ? s.ped + 4 : s.nose + ((s.ped - s.nose) * i) / cols))
  const mid = (x: number) => {
    const t = yAt(top, x)
    const b = yAt(bot, x)
    return t + (b - t) * 0.48
  }
  for (let i = 0; i < cols; i++) {
    const [a, b] = [xs[i]!, xs[i + 1]!]
    const T0: Pt = [a, yAt(top, a) - 9]
    const T1: Pt = [b, yAt(top, b) - 9]
    const M0: Pt = [a, mid(a)]
    const M1: Pt = [b, mid(b)]
    const B0: Pt = [a, yAt(bot, a) + 9]
    const B1: Pt = [b, yAt(bot, b) + 9]
    const k = i % 2 ? 0.06 : -0.04
    facets.push({ points: pts([T0, T1, M0]), fill: shade(s.back, k) })
    facets.push({ points: pts([T1, M1, M0]), fill: shade(s.back, 0.14 + k) })
    facets.push({ points: pts([M0, M1, B0]), fill: shade(s.belly, -0.06 - k / 2) })
    facets.push({ points: pts([M1, B1, B0]), fill: shade(s.belly, 0.08 + k / 2) })
  }

  type Mark = { kind: 'circle'; cx: number; cy: number; r: number; fill: string; opacity: number } | { kind: 'poly'; p: Poly }
  const marks: Mark[] = []
  const dark = shade(s.back, -0.45)
  for (const pat of s.pattern ?? []) {
    if (pat === 'bars') {
      for (let x = s.nose + 40; x < s.ped - 10; x += 16) marks.push({ kind: 'poly', p: { points: pts([[x, 10], [x + 6, 10], [x + 3, 90], [x - 3, 90]]), fill: dark, opacity: 0.28 } })
    } else if (pat === 'scales' || pat === 'dots') {
      for (let x = s.nose + s.gill + 4; x < s.ped - 4; x += 9)
        for (let y = yAt(top, x) + 5, r = 0; y < yAt(bot, x) - 3; y += 7, r++) {
          const cx = x + (r % 2) * 4.5
          if (pat === 'dots') marks.push({ kind: 'circle', cx, cy: y, r: 1.4, fill: dark, opacity: 0.45 })
          else marks.push({ kind: 'poly', p: { points: pts([[cx - 3, y - 2], [cx, y + 1.5], [cx + 3, y - 2]]), fill: 'none', opacity: 0.3 } })
        }
    } else if (pat === 'spots') {
      const seeds = [0.12, 0.31, 0.47, 0.58, 0.73, 0.86, 0.22, 0.65, 0.4, 0.8]
      seeds.forEach((u, i) => {
        const x = s.nose + s.gill + (s.ped - s.nose - s.gill) * u
        const t = yAt(top, x)
        const b = yAt(bot, x)
        marks.push({ kind: 'circle', cx: x, cy: t + (b - t) * (0.2 + 0.5 * seeds[(i + 3) % seeds.length]!), r: 2.5 + (i % 3), fill: dark, opacity: 0.4 })
      })
    } else if (pat === 'tailspot') {
      marks.push({ kind: 'circle', cx: s.ped - 6, cy: 50, r: 4.5, fill: dark, opacity: 0.7 })
    } else if (pat === 'redbelly') {
      const x0 = s.nose + 10
      const x1 = s.peak + 34
      const band: Pt[] = []
      for (let x = x0; x <= x1; x += 6) band.push([x, mid(x) + 6 + ((x - x0) / (x1 - x0)) * 4])
      marks.push({ kind: 'poly', p: { points: pts([...band, [x1, 100], [x0, 100]]), fill: '#e8733f', opacity: 0.55 } })
    }
  }

  const gx = s.nose + s.gill
  const gill = pts([[gx - 4, yAt(top, gx) + 4], [gx, 50], [gx - 3, yAt(bot, gx) - 3]])
  const px = gx + 4
  const py = mid(px) + 3
  const pectoral: Poly = { points: pts([[px, py - 3], [px + 9, py + 1], [px + 17, py + 8], [px + 8, py + 9], [px + 1, py + 2]]), fill: shade(s.fin, -0.05), opacity: 0.85 }
  const ex = s.nose + Math.max(9, s.gill * 0.38)
  const eyeY = yAt(top, ex) + (50 - yAt(top, ex)) * 0.55 + s.eyeDy
  const barbels: string[] = []
  if (s.barbels > 0) {
    const n0: Pt = [s.nose + 3, 50 + s.mouthY + 1]
    const b = s.barbels
    barbels.push(pts([n0, [n0[0] + b * 0.4, n0[1] + b * 0.35], [n0[0] + b * 0.9, n0[1] + b * 0.45]]))
    barbels.push(pts([n0, [n0[0] - 2, n0[1] + b * 0.4]]))
    if (b > 15) barbels.push(pts([[s.nose + 6, 50 + s.mouthY - 2], [s.nose + b * 0.5, 50 - s.top * 0.2], [s.nose + b, 50 - 2]]))
  }
  return {
    body,
    fins,
    facets,
    marks: marks as FishDrawing['marks'],
    pectoral,
    eye: { cx: ex, cy: eyeY, r: s.eye, ring: s.redEye ? '#d33a2c' : '#f2efe6' },
    gill,
    barbels,
    line: shade(s.back, -0.4),
  }
}
