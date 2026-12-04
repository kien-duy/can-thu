/**
 * Phong cảnh xa bao quanh hồ câu (cảnh 3D): đất nối dài ra tới chân trời, rặng cây, nhà ống, ruộng, làng, đình,
 * đồi núi nhiều lớp, mây; cùng bảng màu trời theo giờ và thời tiết. Hàm thuần (không đụng three, không đụng DOM)
 * để test được: tất định theo địa điểm, máy yếu ít lớp hơn, không gì nằm trên mặt hồ hay trong khu chơi.
 *
 * Mọi thứ ở đây nằm ngoài khu chơi PLAY (khung bao các mảnh đất của terrain.ts) và lùi thêm một khoảng: sau lưng
 * người câu lùi tới z ≥ 14 (camera xoay xa nhất tới z ≈ 13,6, nên không vật nào chen giữa camera và người câu).
 * Scene3D.tsx dựng các khối này thành vài mesh gộp (scene3d/backdropMesh.ts); bài kiểm tra cảnh (audit.ts) đọc
 * cùng danh sách này.
 */
import type { Quality } from '../../game/prefs'
import { skyPhase, type WeatherLook } from '../../game/crossSection'
import { createRng, type Rng } from '../../sim/rng'
import type { Theme } from './layout'
import { highland, NEAR_BANK_Y } from './terrain'

// ---------------------------------------------------------------- khung

/** Khung bao các mảnh đất của khu chơi (terrain.ts): x ±80, z từ -48 (sau bờ xa) tới 9 (sau lưng người câu). */
export const PLAY = { x0: -80, x1: 80, z0: -48, z1: 9 } as const
/** Phông xa bắt đầu ngoài khung này: rộng hơn PLAY, sau lưng lùi tới chỗ camera không bao giờ tới. */
export const SAFE = { x0: -82, x1: 82, z0: -50, z1: 14 } as const
/** Mặt đất nối dài (thấp nhất trong các mặt đất của khu chơi, nên vách khối đất luôn che chỗ nối). */
export const SHEET_Y = NEAR_BANK_Y
/** Bán kính mặt đất nối dài quanh tâm khung (m): xa hơn tầm sương mù, mép không bao giờ lộ. */
export const WORLD_R = 470
/** Bán kính vòm trời (theo camera), nhỏ hơn camera.far = 500. */
export const DOME_R = 480
/** Sông ở bến sông làng: lòng sông giữa bờ xa (z -28) và bờ gần (z 1), rộng 29 m. */
export const RIVER = { zFar: -28, zNear: 1 } as const

const CX = (SAFE.x0 + SAFE.x1) / 2
const CZ = (SAFE.z0 + SAFE.z1) / 2
const HX = (SAFE.x1 - SAFE.x0) / 2
const HZ = (SAFE.z1 - SAFE.z0) / 2
/** Hướng nhìn ra hồ từ chỗ ngồi (z âm). */
const FRONT = -Math.PI / 2

/** Điểm cách mép khung SAFE một khoảng `off` (m) theo góc θ (x = cos θ, z = sin θ) quanh tâm khung. */
export function ringPoint(theta: number, off: number): [number, number] {
  const c = Math.cos(theta)
  const s = Math.sin(theta)
  const edge = Math.min(Math.abs(c) > 1e-6 ? HX / Math.abs(c) : Infinity, Math.abs(s) > 1e-6 ? HZ / Math.abs(s) : Infinity)
  return [CX + c * (edge + off), CZ + s * (edge + off)]
}

/** Độ "hướng ra trước" của góc θ: 1 là thẳng trước mặt người câu (bên kia hồ), 0 là sau lưng. */
const frontness = (theta: number) => (1 + Math.cos(theta - FRONT)) / 2

// ---------------------------------------------------------------- khối

type P2 = readonly [number, number]
type P3 = readonly [number, number, number]

/**
 * Một khối của phông xa. Toạ độ thế giới (m), màu hex (chưa nhân ánh sáng: Scene3D phủ ánh sáng và sương theo giờ).
 * ridge: dải đồi núi quanh cảnh (khép kín, hoặc đứt đoạn chỗ sông chảy qua): đỉnh `top` [x, z, cao], sườn trong
 * `mid` [x, z, y] và chân trong `inner`, chân ngoài `outer`; box: khối hộp (nhà, tường, rào); roof: mái (hai mái, bốn mái, đình hai tầng mái);
 * blob: khối tròn (tán cây, mây trên đỉnh núi); cone: nón (thông, ngọn tre: `lean` nghiêng ra theo hướng `ry`); cyl: trụ (cột điện, bồn nước, bánh xe);
 * patch: mặt phẳng (ruộng); streak: dải (thác nước).
 */
export type Part =
  | { k: 'ridge'; tag: string; top: P3[]; mid: P3[]; inner: P2[]; outer: P2[]; low: string; high: string; closed: boolean }
  | { k: 'box'; tag: string; x: number; y: number; z: number; w: number; h: number; d: number; ry: number; c: string }
  | { k: 'roof'; tag: string; x: number; y: number; z: number; w: number; h: number; d: number; ry: number; c: string; style: 'gable' | 'hip' }
  | { k: 'blob'; tag: string; x: number; y: number; z: number; r: number; sx: number; sy: number; ry: number; c: string }
  | { k: 'cone'; tag: string; x: number; y: number; z: number; r: number; h: number; c: string; lean?: number; ry?: number }
  | { k: 'cyl'; tag: string; x: number; y: number; z: number; r: number; h: number; c: string; ax?: 'x' | 'z' }
  | { k: 'patch'; tag: string; pts: P2[]; y: number; c: string }
  | { k: 'streak'; tag: string; pts: P3[]; w: number; c: string }

export type Cloud = { puffs: { x: number; y: number; z: number; r: number; sx: number; sy: number }[] }

export type Backdrop = {
  parts: Part[]
  /** dây điện võng giữa các cột: mỗi dây một đường gấp khúc */
  wires: P3[][]
  /** sông chảy tiếp ra ngoài khu chơi (bến sông làng): mỗi đoạn một đa giác [x, z] */
  water: P2[][]
  /** mây trôi chậm (máy yếu không có) */
  clouds: Cloud[]
  /** lỗ của mặt đất nối dài: khu chơi (và lòng sông chảy tiếp), theo thứ tự quanh viền */
  hole: P2[]
}

// ---------------------------------------------------------------- sông chảy tiếp (bến sông làng)

/** Đường giữa lòng sông chảy tiếp về hai phía: bên trái uốn ra sau lưng, bên phải uốn về phía trước. */
const RIVER_MID_Z = (RIVER.zFar + RIVER.zNear) / 2
const RIVER_HALF = (RIVER.zNear - RIVER.zFar) / 2
const RIVER_LEFT: P2[] = [[-80, RIVER_MID_Z], [-100, RIVER_MID_Z], [-128, -11], [-156, -1], [-180, 18], [-198, 46], [-210, 82], [-218, 130], [-222, 190], [-224, 260], [-225, 330]]
const RIVER_RIGHT: P2[] = [[80, RIVER_MID_Z], [100, RIVER_MID_Z], [126, -16], [152, -26], [174, -44], [190, -70], [200, -104], [206, -150], [209, -210], [211, -280], [212, -340]]

/** Hai bờ của một đoạn sông từ đường giữa: [bờ trái theo chiều chảy, bờ phải theo chiều chảy]. */
function banks(mid: P2[], half: number): [P2[], P2[]] {
  const l: P2[] = []
  const r: P2[] = []
  mid.forEach((p, i) => {
    // pháp tuyến: đỉnh đầu theo đoạn đầu (cắt vuông góc ở mép khu chơi), các đỉnh sau trung bình hai đoạn kề
    const a = mid[Math.max(0, i - 1)]!
    const b = mid[Math.min(mid.length - 1, i + 1)]!
    const [dx, dz] = i === 0 ? [mid[1]![0] - p[0], mid[1]![1] - p[1]] : [b[0] - a[0], b[1] - a[1]]
    const n = Math.hypot(dx, dz) || 1
    const nx = -dz / n
    const nz = dx / n
    l.push([p[0] + nx * half, p[1] + nz * half])
    r.push([p[0] - nx * half, p[1] - nz * half])
  })
  return [l, r]
}

/**
 * Sông Amazon chảy tiếp: đường giữa và nửa bề rộng mỗi bên, khớp đúng hai đầu sông của terrain.ts ở x = ±80
 * (trái: bờ nam z 1,2, bờ bắc -37; phải: 0,8 và -37,6). Bên trái uốn ra xa phía trước, bên phải uốn ra sau lưng.
 */
const AMAZON_LEFT = { half: 19.1, mid: [[-80, -17.9], [-100, -17.9], [-128, -22], [-156, -34], [-180, -58], [-196, -96], [-206, -150], [-211, -220], [-214, -320]] as P2[] }
const AMAZON_RIGHT = { half: 19.2, mid: [[80, -18.4], [100, -18.4], [126, -11], [152, 2], [174, 26], [190, 60], [200, 108], [206, 170], [210, 250], [212, 340]] as P2[] }

/** Đường giữa và nửa bề rộng của hai đoạn sông chảy tiếp [trái, phải]; hồ thì không có. */
function reachesOf(theme: Theme): { mid: P2[]; half: number }[] {
  if (theme === 'river') return [{ mid: RIVER_LEFT, half: RIVER_HALF }, { mid: RIVER_RIGHT, half: RIVER_HALF }]
  if (theme === 'amazon') return [AMAZON_LEFT, AMAZON_RIGHT]
  return []
}

/** Đa giác lòng sông chảy tiếp (bến sông làng, Sông Amazon), mỗi bên một đoạn. */
export function riverReaches(theme: Theme): P2[][] {
  return reachesOf(theme).map(({ mid, half }) => {
    const [l, r] = banks(mid, half)
    return [...l, ...r.reverse()]
  })
}

/** Lỗ của mặt đất nối dài: khung khu chơi, sông thì khoét thêm hai lòng sông chảy tiếp ở mép trái, mép phải. */
export function sheetHole(theme: Theme): P2[] {
  const { x0, x1, z0, z1 } = PLAY
  const rs = reachesOf(theme)
  if (rs.length === 0) return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
  // đi quanh khung theo chiều kim đồng hồ nhìn từ trên (x phải, z xuống): bờ xa, mép phải, sau lưng, mép trái
  const [L, R] = rs as [{ mid: P2[]; half: number }, { mid: P2[]; half: number }]
  const [rl, rr] = banks(R.mid, R.half) // xếp hai bờ theo z ở mép khung
  const rFar = rl[0]![1] < rr[0]![1] ? rl : rr
  const rNear = rFar === rl ? rr : rl
  const [ll, lr] = banks(L.mid, L.half)
  const lFar = ll[0]![1] < lr[0]![1] ? ll : lr
  const lNear = lFar === ll ? lr : ll
  return [[x0, z0], [x1, z0], ...rFar, ...[...rNear].reverse(), [x1, z1], [x0, z1], ...lNear, ...[...lFar].reverse()]
}

/** Điểm (x, z) trong đa giác. */
export function inPolygon(pts: readonly P2[], x: number, z: number) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i]!
    const [xj, zj] = pts[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** Trong khu chơi (khung PLAY)? */
export const inPlay = (x: number, z: number) => x >= PLAY.x0 && x <= PLAY.x1 && z >= PLAY.z0 && z <= PLAY.z1
/** Ngoài khung SAFE (chỗ phông xa được đặt)? */
export const outsideSafe = (x: number, z: number) => x < SAFE.x0 || x > SAFE.x1 || z < SAFE.z0 || z > SAFE.z1

// ---------------------------------------------------------------- dựng

/** Mức chi tiết theo đồ hoạ: số lớp núi, mật độ cây, có mây, có nhà phụ (ban công, bồn nước)… */
export function backdropDetail(q: Quality) {
  return q === 'low' ? { ridges: 2, density: 0.45, clouds: 0, extras: false } : q === 'medium' ? { ridges: 3, density: 1, clouds: 6, extras: true } : { ridges: 4, density: 1.5, clouds: 10, extras: true }
}

type Ctx = { rng: Rng; out: Part[]; wires: P3[][]; water: P2[][]; theme: Theme }

const pick = <T>(rng: Rng, xs: readonly T[]) => xs[Math.floor(rng() * xs.length) % xs.length]!
/** Góc quay để mặt trước (trục +z của khối) nhìn về tâm cảnh. */
const facing = (x: number, z: number) => Math.atan2(CX - x, CZ + 10 - z)

/** Chỗ (x, z) bán kính r có lấn vào sông chảy tiếp không. */
function wet(c: Ctx, x: number, z: number, r: number) {
  for (const poly of c.water) for (let k = 0; k <= 8; k++) if (inPolygon(poly, x + (k ? Math.cos(k * 0.785) * r : 0), z + (k ? Math.sin(k * 0.785) * r : 0))) return true
  return false
}
/** Được đặt: ngoài khung SAFE cả bán kính, không trên sông. */
const free = (c: Ctx, x: number, z: number, r: number) => outsideSafe(x - r, z) && outsideSafe(x + r, z) && outsideSafe(x, z - r) && outsideSafe(x, z + r) && !wet(c, x, z, r)

/**
 * Dải đồi núi khép kín quanh cảnh, cách mép khung `off` m; cao từ hMin tới hMax theo nhiễu (tần số nguyên nên
 * khép vòng liền), nhân `shape(θ)` (vd. phía trước cao hơn sau lưng). Chân trong lùi vào `din` nhưng không vào gần
 * khung hơn 2 m.
 */
function ridge(c: Ctx, tag: string, off: number, din: number, dout: number, hMin: number, hMax: number, n: number, low: string, high: string, shape: (t: number) => number, spikes = 0) {
  const { rng } = c
  const f = [2 + Math.floor(rng() * 3), 5 + Math.floor(rng() * 4), 11 + Math.floor(rng() * 6)]
  const ph = f.map(() => rng() * Math.PI * 2)
  const top: P3[] = []
  const mid: P3[] = []
  const inner: P2[] = []
  const outer: P2[] = []
  const wetAt: boolean[] = []
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 + FRONT
    const noise = 0.5 + 0.3 * Math.sin(f[0]! * t + ph[0]!) + 0.2 * Math.sin(f[1]! * t + ph[1]!) + 0.1 * Math.sin(f[2]! * t + ph[2]!)
    const spike = spikes > 0 && rng() < spikes ? 0.25 + rng() * 0.3 : 0
    const h = Math.max(2, (hMin + (hMax - hMin) * Math.min(1.25, Math.max(0, noise + spike))) * shape(t))
    const jitter = (rng() - 0.5) * 0.3
    const [x, z] = ringPoint(t, off + jitter * din)
    const [ix, iz] = ringPoint(t, Math.max(2, off - din))
    const [ox, oz] = ringPoint(t, off + dout)
    const m = 0.45 + rng() * 0.2
    top.push([x, z, SHEET_Y + h])
    // sườn trong lồi gãy khúc: điểm giữa sườn cao hơn hay thấp hơn mặt phẳng một chút
    mid.push([ix + (x - ix) * m, iz + (z - iz) * m, SHEET_Y - 0.5 + h * (m + (rng() - 0.5) * 0.25)])
    inner.push([ix, iz])
    outer.push([ox, oz])
    // chỗ sông chảy qua: dọc lát cắt từ chân trong ra chân ngoài có điểm nào trên sông không
    wetAt.push(Array.from({ length: 9 }, (_, k) => k / 8).some((u) => wet(c, ix + (ox - ix) * u, iz + (oz - iz) * u, 6)))
  }
  const slope = { top, mid, inner }
  if (!wetAt.some(Boolean)) {
    c.out.push({ k: 'ridge', tag, top, mid, inner, outer, low, high, closed: true })
    return slope
  }
  // sông cắt qua: chia thành các đoạn khô, hai đầu mỗi đoạn hạ thấp dần xuống chân (đồi thoải xuống bờ sông)
  const start = wetAt.indexOf(true)
  let run: number[] = []
  const flush = () => {
    if (run.length >= 2) {
      const L = run.length
      const taper = (k: number) => Math.min(1, (Math.min(k, L - 1 - k) + 0.6) / 3)
      const sub = <T>(xs: T[]) => run.map((i) => xs[i]!)
      c.out.push({
        k: 'ridge',
        tag,
        top: run.map((i, k) => [top[i]![0], top[i]![1], SHEET_Y + (top[i]![2] - SHEET_Y) * taper(k)] as const),
        mid: run.map((i, k) => [mid[i]![0], mid[i]![1], SHEET_Y - 0.5 + (mid[i]![2] - SHEET_Y + 0.5) * taper(k)] as const),
        inner: sub(inner),
        outer: sub(outer),
        low,
        high,
        closed: false,
      })
    }
    run = []
  }
  for (let s = 1; s <= n; s++) {
    const i = (start + s) % n
    if (wetAt[i]) flush()
    else run.push(i)
  }
  flush()
  return slope
}

/** Một điểm trên sườn trong của dải núi (đỉnh i, t: 0 chân → 1 đỉnh). */
/** Trả về [x, y, z] (y: độ cao trên sườn). */
function onSlope(r: { top: P3[]; mid: P3[]; inner: P2[] }, i: number, t: number): [number, number, number] {
  const n = r.top.length
  const k = ((i % n) + n) % n
  const a = r.inner[k]!
  const m = r.mid[k]!
  const b = r.top[k]!
  if (t < 0.5) {
    const u = t / 0.5
    return [a[0] + (m[0] - a[0]) * u, SHEET_Y - 0.5 + (m[2] - SHEET_Y + 0.5) * u, a[1] + (m[1] - a[1]) * u]
  }
  const u = (t - 0.5) / 0.5
  return [m[0] + (b[0] - m[0]) * u, m[2] + (b[2] - m[2]) * u, m[1] + (b[1] - m[1]) * u]
}

/** Tán cây tròn (hồ dịch vụ), máy mạnh thêm thân. */
function roundTree(c: Ctx, x: number, z: number, h: number, trunk: boolean) {
  const g = pick(c.rng, ['#4f7d43', '#3f6b3a', '#5b8a48', '#46733d', '#6a9150'])
  c.out.push({ k: 'cyl', tag: 'tree belt', x, y: SHEET_Y, z, r: h * (trunk ? 0.05 : 0.04), h: h * 0.5, c: '#5b4630' })
  c.out.push({ k: 'blob', tag: 'tree belt', x, y: SHEET_Y + h * 0.66, z, r: h * 0.3, sx: 1 + c.rng() * 0.3, sy: 0.9, ry: c.rng() * 3, c: g })
}
/** Bụi tre: vài thân gầy nghiêng xoè ra, ngọn là mấy chùm lá dài so le, chúi theo hướng thân nghiêng. */
function bamboo(c: Ctx, x: number, z: number, h: number, tag: string) {
  const { rng } = c
  const a0 = rng() * Math.PI * 2
  for (let k = 0; k < 3; k++) {
    const a = a0 + k * 2.1
    const lean = 0.12 + rng() * 0.12
    const hh = h * (0.8 + rng() * 0.25)
    c.out.push({ k: 'cone', tag, x, y: SHEET_Y - 0.2, z, r: 0.16, h: hh, lean, ry: a, c: '#8a9a4a' })
    // chùm lá: dọc theo thân nghiêng, càng lên cao càng chìa ra
    for (const [u, r] of [[0.55, 0.2], [0.82, 0.16]] as const) {
      const out = Math.sin(lean) * hh * u
      c.out.push({ k: 'blob', tag, x: x + Math.sin(a) * out, y: SHEET_Y + hh * u, z: z + Math.cos(a) * out, r: hh * r, sx: 0.8, sy: 1.35, ry: a, c: pick(rng, ['#7fa04a', '#6b8f3a', '#8aa852', '#5f8a3a']) })
    }
  }
}
/** Cây dừa: thân trụ, tán dẹt. */
function palm(c: Ctx, x: number, z: number, h: number, tag: string) {
  c.out.push({ k: 'cyl', tag, x, y: SHEET_Y, z, r: 0.22, h, c: '#6b5a40' })
  c.out.push({ k: 'blob', tag, x, y: SHEET_Y + h, z, r: h * 0.28, sx: 1.1, sy: 0.35, ry: c.rng() * 3, c: '#55803a' })
}
/** Thông: hai tầng nón. */
function pine(c: Ctx, x: number, y: number, z: number, h: number, tag: string) {
  const g = pick(c.rng, ['#2f5233', '#3d6440', '#34573a', '#456b45'])
  c.out.push({ k: 'cone', tag, x, y, z, r: h * 0.26, h: h * 0.7, c: g })
  c.out.push({ k: 'cone', tag, x, y: y + h * 0.4, z, r: h * 0.19, h: h * 0.6, c: g })
}

/** Rặng cây quanh cảnh: n cây rải đều theo góc, cách mép khung offMin..offMax. */
function belt(c: Ctx, n: number, offMin: number, offMax: number, plant: (x: number, z: number, h: number, i: number) => void, hMin: number, hMax: number, keep: (t: number) => boolean = () => true, backPush = 0) {
  for (let i = 0; i < n; i++) {
    const t = ((i + c.rng() * 0.9) / n) * Math.PI * 2
    // sau lưng người câu (camera xoay nhìn ngược lại thấy rất gần) thì lùi thêm backPush
    const off = offMin + c.rng() * (offMax - offMin) + backPush * (1 - frontness(t))
    const h = hMin + c.rng() * (hMax - hMin)
    const [x, z] = ringPoint(t, off)
    if (!keep(t) || !free(c, x, z, h * 0.4)) continue
    plant(x, z, h, i)
  }
}

/** Nhà ống: thân hộp hẹp sâu, mặt tiền nhìn về hồ; mái tôn, mái ngói hay sân thượng có bồn nước inox. */
function tubeHouse(c: Ctx, x: number, z: number, extras: boolean) {
  const { rng } = c
  const w = 4 + rng() * 1.5
  const d = 9 + rng() * 5
  const floors = 2 + Math.floor(rng() * 3)
  const h = floors * 3.2
  const ry = facing(x, z)
  if (!free(c, x, z, d * 0.6)) return
  const wall = pick(rng, ['#e9d8a6', '#cfe3d0', '#f1c9b8', '#e8e4da', '#bcd3e0', '#f3e2b3', '#d9d2c3'])
  c.out.push({ k: 'box', tag: 'tube house', x, y: SHEET_Y, z, w, h, d, ry, c: wall })
  const roof = rng()
  if (roof < 0.4) c.out.push({ k: 'roof', tag: 'tube house', x, y: SHEET_Y + h, z, w: w + 0.4, h: 1.2, d: d + 0.4, ry, c: pick(rng, ['#7f97a8', '#a24d3c', '#5f7f8f']), style: 'gable' })
  else if (roof < 0.7) c.out.push({ k: 'roof', tag: 'tube house', x, y: SHEET_Y + h, z, w: w + 0.3, h: 1.6, d: d * 0.5, ry, c: '#b35a3c', style: 'hip' })
  else if (extras) {
    // sân thượng: bồn nước inox nằm trên mái
    c.out.push({ k: 'cyl', tag: 'tube house', x, y: SHEET_Y + h, z, r: 0.6, h: 1.1, c: '#c9ccd0' })
  }
  if (extras) {
    // ban công tầng trên: dải tối ngang mặt tiền
    const fx = x + Math.sin(ry) * (d / 2 + 0.3)
    const fz = z + Math.cos(ry) * (d / 2 + 0.3)
    c.out.push({ k: 'box', tag: 'tube house', x: fx, y: SHEET_Y + h - 2.6, z: fz, w: w * 0.86, h: 1.3, d: 0.5, ry, c: '#5d6466' })
  }
}

/** Nhà làng: tường vôi, mái ngói đỏ hai mái. */
function villageHouse(c: Ctx, x: number, z: number, ry: number) {
  const { rng } = c
  const w = 6 + rng() * 2
  const d = 5 + rng() * 1.5
  const h = 2.8 + rng() * 0.6
  c.out.push({ k: 'box', tag: 'village house', x, y: SHEET_Y, z, w, h, d, ry, c: pick(rng, ['#d9cdb5', '#c9b99a', '#e2d6bf']) })
  c.out.push({ k: 'roof', tag: 'village house', x, y: SHEET_Y + h, z, w: w + 0.8, h: 2.4, d: d + 0.8, ry, c: pick(rng, ['#a8543a', '#9a4a36', '#b4603f']), style: 'gable' })
}

/** Cột điện và dây võng nối các cột (đường gấp khúc qua `pts`). */
function powerLine(c: Ctx, pts: P2[], h: number) {
  const tops: P3[] = []
  for (const [x, z] of pts) {
    if (!free(c, x, z, 0.3)) continue
    c.out.push({ k: 'cyl', tag: 'power pole', x, y: SHEET_Y, z, r: 0.14, h, c: '#8d8a84' })
    tops.push([x, SHEET_Y + h - 0.4, z])
  }
  for (let i = 0; i + 1 < tops.length; i++) {
    const a = tops[i]!
    const b = tops[i + 1]!
    const len = Math.hypot(b[0] - a[0], b[2] - a[2])
    if (len > 40) continue
    for (const dy of [0, -0.7]) {
      const wire: P3[] = []
      for (let k = 0; k <= 8; k++) {
        const u = k / 8
        wire.push([a[0] + (b[0] - a[0]) * u, a[1] + dy - len * 0.035 * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u])
      }
      c.wires.push(wire)
    }
  }
}

/** Hồ Đồng Xanh: ao dịch vụ ven đô. Rặng cây nhiều lớp, dãy nhà ống, tháp nước, cột điện, đồi thấp trong sương; sau lưng có rào, hàng rào cây, xe máy dựng. */
function feePond(c: Ctx, q: Quality) {
  const D = backdropDetail(q)
  const { rng } = c
  // rặng cây: hai lớp quanh cảnh, lớp sau cao hơn
  belt(c, Math.round(70 * D.density), 1, 10, (x, z, h) => roundTree(c, x, z, h, q === 'high'), 5, 8, undefined, 7)
  belt(c, Math.round(50 * D.density), 14, 26, (x, z, h) => roundTree(c, x, z, h, false), 7, 11, undefined, 10)
  // dãy nhà ống dọc đường phía trước và hai bên (mặt tiền nhìn về hồ), thưa dần ra sau lưng
  const houses = Math.round(34 * D.density)
  for (let i = 0; i < houses; i++) {
    const t = FRONT + (rng() - 0.5) * Math.PI * 1.7
    const [x, z] = ringPoint(t, 30 + rng() * 40)
    tubeHouse(c, x, z, D.extras)
  }
  // nhà phía sau lưng, sau hàng rào cây
  for (let i = 0; i < Math.round(8 * D.density); i++) {
    const [x, z] = ringPoint(Math.PI / 2 + (rng() - 0.5) * 1.6, 45 + rng() * 35)
    tubeHouse(c, x, z, D.extras)
  }
  // tháp nước của khu dân cư: bồn trên cột
  const [tx, tz] = ringPoint(FRONT - 0.55, 52)
  c.out.push({ k: 'cyl', tag: 'water tower', x: tx, y: SHEET_Y, z: tz, r: 0.9, h: 19, c: '#a9a59c' })
  c.out.push({ k: 'cyl', tag: 'water tower', x: tx, y: SHEET_Y + 19, z: tz, r: 3.4, h: 4.2, c: '#b9b5ad' })
  c.out.push({ k: 'roof', tag: 'water tower', x: tx, y: SHEET_Y + 23.2, z: tz, w: 6.8, h: 1.4, d: 6.8, ry: 0.4, c: '#8f8b84', style: 'hip' })
  // cột điện: một dãy chạy ngang phía trước (sau rặng cây đầu), một dãy dọc bên phải
  const front: P2[] = []
  for (let x = -150; x <= 150; x += 26) front.push([x, SAFE.z0 - 13 - Math.sin(x / 40) * 2])
  powerLine(c, front, 10)
  const right: P2[] = []
  for (let z = SAFE.z0 - 13; z <= 60; z += 26) right.push([SAFE.x1 + 12, z])
  powerLine(c, right, 10)
  // sau lưng người câu: bờ đất chạy tiếp, rào gỗ thấp, hàng rào cây, một chiếc xe máy dựng ở chỗ hở
  const fz = SAFE.z1 + 0.6
  const gap = [3.6, 7.4] as const
  for (let x = -30; x <= 30; x += 2.5) if (x < gap[0] || x > gap[1]) c.out.push({ k: 'cyl', tag: 'fence', x, y: SHEET_Y, z: fz, r: 0.06, h: 1.05, c: '#7a5b3a' })
  for (const [a, b] of [[-30, gap[0]], [gap[1], 30]] as const)
    for (const y of [0.45, 0.85]) c.out.push({ k: 'box', tag: 'fence', x: (a + b) / 2, y: SHEET_Y + y, z: fz, w: b - a, h: 0.07, d: 0.05, ry: 0, c: '#8a6a45' })
  for (let x = -38; x <= 38; x += 1.6) {
    if (x > gap[0] - 0.5 && x < gap[1] + 0.5) continue
    c.out.push({ k: 'blob', tag: 'hedge', x: x + (rng() - 0.5) * 0.4, y: SHEET_Y + 0.7, z: fz + 1.6 + rng() * 0.4, r: 1.05, sx: 1, sy: 0.75, ry: rng() * 3, c: pick(rng, ['#3f6b3a', '#4a7a40', '#365f33']) })
  }
  motorbike(c, (gap[0] + gap[1]) / 2, fz + 1.2)
}

/** Xe máy dựng: hai bánh, thân, yên, ghi đông; nằm dọc trục x. */
function motorbike(c: Ctx, x: number, z: number) {
  const tag = 'motorbike'
  for (const dx of [-0.62, 0.62]) c.out.push({ k: 'cyl', tag, x: x + dx, y: SHEET_Y + 0.3, z, r: 0.3, h: 0.1, c: '#222222', ax: 'z' })
  c.out.push({ k: 'box', tag, x, y: SHEET_Y + 0.35, z, w: 1.1, h: 0.38, d: 0.3, ry: 0, c: '#b23a2e' })
  c.out.push({ k: 'box', tag, x: x - 0.15, y: SHEET_Y + 0.73, z, w: 0.62, h: 0.1, d: 0.28, ry: 0, c: '#1d1d1d' })
  c.out.push({ k: 'box', tag, x: x + 0.55, y: SHEET_Y + 0.6, z, w: 0.08, h: 0.5, d: 0.08, ry: 0, c: '#555555' })
  c.out.push({ k: 'box', tag, x: x + 0.55, y: SHEET_Y + 1.05, z, w: 0.08, h: 0.06, d: 0.62, ry: 0, c: '#333333' })
}

/** Bến sông làng: sông uốn đi hai phía, ruộng có bờ, lũy tre bao làng mái ngói, mái đình, đồi xa. */
function river(c: Ctx, q: Quality) {
  const D = backdropDetail(q)
  const { rng } = c
  c.water.push(...riverReaches('river'))
  // làng: nhà mái ngói quây trong lũy tre, vài cây dừa
  const villages = [
    [FRONT - 0.75, 70],
    [FRONT + 0.6, 95],
    [FRONT + 0.05, 128],
    [0.45, 42],
    [Math.PI - 0.5, 50],
    [Math.PI / 2 + 0.35, 38],
  ] as const
  const centres: P2[] = [ringPoint(FRONT - 0.32, 84)] // mái đình (dựng bên dưới)
  villages.slice(0, q === 'low' ? 3 : villages.length).forEach(([t, off]) => {
    const [vx, vz] = ringPoint(t, off)
    if (!free(c, vx, vz, 18)) return
    centres.push([vx, vz])
    const n = 4 + Math.floor(rng() * 4)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng()
      const rr = 4 + rng() * 8
      villageHouse(c, vx + Math.cos(a) * rr, vz + Math.sin(a) * rr, facing(vx, vz) + (rng() - 0.5) * 0.6)
    }
    const hedge = Math.round(16 * Math.max(0.6, D.density))
    for (let i = 0; i < hedge; i++) {
      const a = (i / hedge) * Math.PI * 2
      if (Math.abs(Math.sin(a - facing(vx, vz))) < 0.15 && Math.cos(a - facing(vx, vz)) > 0) continue // cổng làng
      bamboo(c, vx + Math.cos(a) * 17, vz + Math.sin(a) * 17, 8 + rng() * 3, 'bamboo hedge')
    }
    for (let i = 0; i < 2; i++) palm(c, vx + (rng() - 0.5) * 16, vz + (rng() - 0.5) * 16, 7 + rng() * 3, 'palm')
  })
  // ruộng lúa có bờ phía bên kia sông (sau bờ xa) và hai bên: ô ruộng xen màu mạ non, nước, lúa chín
  const cell = { w: 22, d: 14 }
  const rows = q === 'low' ? 4 : 7
  for (let r = 0; r < rows; r++)
    for (let x = -176; x < 176; x += cell.w) {
      const z = SAFE.z0 - 4 - r * cell.d
      const cx = x + cell.w / 2
      const cz = z - cell.d / 2
      if (!free(c, cx, cz, cell.w * 0.5) || centres.some(([x2, z2]) => Math.hypot(cx - x2, cz - z2) < 26)) continue
      const tone = pick(rng, ['#8fb35a', '#9db6a8', '#a3c066', '#c9b45a', '#7fa84f', '#a8bfb0'])
      c.out.push({ k: 'patch', tag: 'paddy', pts: [[x, z], [x + cell.w, z], [x + cell.w, z - cell.d], [x, z - cell.d]], y: SHEET_Y + 0.06, c: tone })
      if (D.extras) {
        // bờ ruộng: hai cạnh của mỗi ô (ô bên cạnh vẽ nốt hai cạnh kia)
        c.out.push({ k: 'box', tag: 'dike', x: cx, y: SHEET_Y, z, w: cell.w, h: 0.35, d: 0.7, ry: 0, c: '#7d8a4c' })
        c.out.push({ k: 'box', tag: 'dike', x, y: SHEET_Y, z: cz, w: 0.7, h: 0.35, d: cell.d, ry: 0, c: '#7d8a4c' })
      }
    }
  // mái đình làng: hai tầng mái cong sẫm, đứng giữa cánh đồng phía trước bên trái
  const [px, pz] = centres[0]!
  const pry = facing(px, pz)
  c.out.push({ k: 'box', tag: 'dinh', x: px, y: SHEET_Y, z: pz, w: 14, h: 0.8, d: 9, ry: pry, c: '#9a9183' })
  c.out.push({ k: 'box', tag: 'dinh', x: px, y: SHEET_Y + 0.8, z: pz, w: 12, h: 3.6, d: 7.4, ry: pry, c: '#c7b28c' })
  c.out.push({ k: 'roof', tag: 'dinh', x: px, y: SHEET_Y + 4.4, z: pz, w: 16, h: 2.4, d: 10.5, ry: pry, c: '#6f3a2c', style: 'hip' })
  c.out.push({ k: 'box', tag: 'dinh', x: px, y: SHEET_Y + 6.2, z: pz, w: 7, h: 1.6, d: 4.4, ry: pry, c: '#b8a07a' })
  c.out.push({ k: 'roof', tag: 'dinh', x: px, y: SHEET_Y + 7.6, z: pz, w: 10, h: 2.2, d: 6.4, ry: pry, c: '#6a3528', style: 'hip' })
  c.out.push({ k: 'box', tag: 'dinh', x: px, y: SHEET_Y + 9.7, z: pz, w: 4.2, h: 0.45, d: 0.4, ry: pry, c: '#8a5a3a' })
  c.out.push({ k: 'blob', tag: 'dinh', x: px + 11, y: SHEET_Y + 7, z: pz - 3, r: 6, sx: 1.2, sy: 0.85, ry: 0, c: '#3f6b3a' }) // cây đa đầu đình
  // lũy tre, dừa dọc hai bờ sông chảy tiếp và quanh cảnh
  belt(c, Math.round(60 * D.density), 1, 12, (x, z, h, i) => (i % 5 ? bamboo(c, x, z, h, 'bamboo belt') : palm(c, x, z, h * 0.9, 'palm')), 7, 10, (t) => frontness(t) < 0.75, 12)
  for (const reach of c.water)
    for (let i = 4; i < reach.length; i += q === 'low' ? 3 : 1) {
      const [x, z] = reach[i]!
      const dir = Math.atan2(z - CZ, x - CX)
      const [ox, oz] = [x + Math.cos(dir) * 6, z + Math.sin(dir) * 6]
      if (free(c, ox, oz, 3)) bamboo(c, ox, oz, 8 + rng() * 3, 'river bamboo')
    }
}

/** Hồ núi Mây: sườn thông, nhiều lớp núi nhạt dần vào sương, thác nước trắng, mây vắt ngang núi. */
function mountain(c: Ctx, q: Quality) {
  const D = backdropDetail(q)
  const { rng } = c
  // lớp 1: sườn phủ thông ngay sau rừng; phía trước, hai bên cao, sau lưng thấp hơn (thung lũng mở ra)
  const valley = (t: number) => 0.55 + 0.45 * frontness(t)
  const slopes = ridge(c, 'pine slopes', 32, 30, 40, 12, 22, 72, '#355a38', '#4d6e4c', valley)
  const pines = Math.round(130 * D.density)
  for (let i = 0; i < pines; i++) {
    const k = Math.floor(rng() * slopes.top.length)
    const [x, y, z] = onSlope(slopes, k, 0.14 + rng() * 0.6)
    if (!free(c, x, z, 1.5)) continue
    pine(c, x, y - 0.6, z, 5 + rng() * 4, 'slope pines')
  }
  // thác nước: dải trắng chảy xuống sườn phía trước bên trái, vũng bọt dưới chân
  const wk = Math.round(slopes.top.length * 0.97) % slopes.top.length
  const fall: P3[] = []
  for (let s = 0; s <= 6; s++) {
    const [x, y, z] = onSlope(slopes, wk, 0.92 - s * 0.14)
    // nhích ra khỏi mặt sườn về phía hồ để không chìm vào sườn
    const dir = Math.atan2(CZ - z, CX - x)
    fall.push([x + Math.cos(dir) * 0.8, y + 0.2, z + Math.sin(dir) * 0.8])
  }
  c.out.push({ k: 'streak', tag: 'waterfall', pts: fall, w: 2.4, c: '#e3eef0' })
  const foot = fall.at(-1)!
  c.out.push({ k: 'blob', tag: 'waterfall', x: foot[0], y: foot[1], z: foot[2], r: 2.6, sx: 1.4, sy: 0.35, ry: 0, c: '#eef5f5' })
  // các lớp núi xa: càng xa càng cao, càng xanh lam nhạt
  const layers = [
    { off: 120, din: 55, dout: 60, h: [35, 58], low: '#3f5f55', high: '#6c857f', spikes: 0.12 },
    { off: 210, din: 60, dout: 70, h: [60, 90], low: '#5d7684', high: '#8c9ea8', spikes: 0.15 },
    { off: 300, din: 70, dout: 80, h: [80, 120], low: '#7f93a2', high: '#a3b1bb', spikes: 0.1 },
  ]
  const far = layers.slice(0, D.ridges - 1).map((l, i) => ridge(c, `range ${i + 2}`, l.off, l.din, l.dout, l.h[0]!, l.h[1]!, 60, l.low, l.high, valley, l.spikes))
  // mây vắt ngang sườn lớp núi thứ hai (phía trước)
  if (far[0]) {
    const r2 = far[0]
    for (let i = 0; i < (q === 'low' ? 2 : 4); i++) {
      const k = Math.round(r2.top.length * (0.85 + i * 0.09 + rng() * 0.03)) % r2.top.length
      const [x, y, z] = onSlope(r2, k, 0.55 + rng() * 0.15)
      c.out.push({ k: 'blob', tag: 'cloud band', x, y, z, r: 22 + rng() * 14, sx: 2.2, sy: 0.16, ry: facing(x, z) + Math.PI / 2, c: '#eef2f3' })
    }
  }
}

/** Cây vượt tán rừng mưa: thân thẳng cao, tán xoè rộng dẹt (thấy nhô trên vòm rừng). Tán lấn vào khu chơi, mặt sông thì bỏ. */
function emergent(c: Ctx, x: number, y: number, z: number, h: number, tag: string) {
  const g = pick(c.rng, ['#2f5a34', '#3a6b3a', '#28502f', '#355f36', '#447a3e'])
  const sx = 1.4 + c.rng() * 0.4
  const ry = c.rng() * 3
  if (!free(c, x, z, h * 0.3 * sx + 0.5)) return
  c.out.push({ k: 'cyl', tag, x, y: y - 0.5, z, r: h * 0.035, h: h * 0.75, c: '#6a5a44' })
  c.out.push({ k: 'blob', tag, x, y: y + h * 0.8, z, r: h * 0.3, sx, sy: 0.42, ry, c: g })
}

/**
 * Sông Amazon: sông chảy tiếp hai phía, vòm rừng mưa kín bờ (một dải "đồi" thấp sẫm màu lá ngay sau khu chơi),
 * cây vượt tán nhô lên trên vòm, cọ dọc hai bờ sông chảy tiếp; xa hơn là vòm rừng nhạt dần trong hơi nước.
 * Không nhà, không ruộng, không dây điện.
 */
function amazon(c: Ctx, q: Quality) {
  const D = backdropDetail(q)
  const { rng } = c
  c.water.push(...riverReaches('amazon'))
  // vòm rừng gần: thấp, gợn, sát mép khu chơi (sau hàng cây của khu chơi), phía trước cao hơn chút
  const canopy = ridge(c, 'rainforest canopy', 6, 4, 34, 13, 21, 96, '#22402a', '#355f36', (t) => 0.8 + 0.2 * frontness(t))
  const n = Math.round(110 * D.density)
  for (let i = 0; i < n; i++) {
    const k = Math.floor(rng() * canopy.top.length)
    const [x, y, z] = onSlope(canopy, k, 0.55 + rng() * 0.4)
    if (!free(c, x, z, 3)) continue
    emergent(c, x, y, z, 9 + rng() * 7, 'emergent trees')
  }
  // cọ, cây ven hai bờ sông chảy tiếp
  for (const reach of c.water)
    for (let i = 3; i < reach.length; i += q === 'low' ? 3 : 1) {
      const [x, z] = reach[i]!
      const dir = Math.atan2(z - CZ, x - CX)
      const [ox, oz] = [x + Math.cos(dir) * 5, z + Math.sin(dir) * 5]
      if (!free(c, ox, oz, 3)) continue
      if (i % 3) emergent(c, ox, SHEET_Y, oz, 12 + rng() * 6, 'river forest')
      else palm(c, ox, oz, 8 + rng() * 3, 'palm')
    }
  // vòm rừng xa, nhạt dần vào hơi nước
  ridge(c, 'far canopy', 90, 40, 60, 16, 26, 64, '#3f5f48', '#5b7a62', (t) => 0.6 + 0.4 * frontness(t))
  if (D.ridges >= 3) ridge(c, 'far canopy 2', 200, 60, 70, 18, 32, 48, '#6f8a80', '#8ea39a', (t) => 0.5 + 0.5 * frontness(t))
}

/** Mây trôi: vài cụm mây low-poly rải quanh trời, mỗi cụm vài khối dẹt. */
function clouds(rng: Rng, n: number, theme: Theme): Cloud[] {
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + rng() * 0.8) / n) * Math.PI * 2
    const dist = 190 + rng() * 140
    const y = (highland(theme) ? 120 : 70) + rng() * 50
    const x = Math.cos(a) * dist
    const z = Math.sin(a) * dist
    const puffs = 4 + Math.floor(rng() * 4)
    const along = a + Math.PI / 2
    return {
      puffs: Array.from({ length: puffs }, (_, k) => {
        const u = (k - (puffs - 1) / 2) * (9 + rng() * 4)
        const r = 9 + rng() * 8 - Math.abs(k - (puffs - 1) / 2) * 1.5
        return { x: x + Math.cos(along) * u, y: y + rng() * 4, z: z + Math.sin(along) * u, r, sx: 1.2, sy: 0.55 }
      }),
    }
  })
}

const CACHE = new Map<string, Backdrop>()
/** hồ mới dùng chung cách dựng phông với hồ cũ nhưng rút số khác, để làng, núi không y hệt; hồ cũ giữ nguyên số */
const SALT: Record<Theme, number> = { fee_pond: 0, river: 0, mountain: 0, lotus: 17, quarry: 43, amazon: 71 }


/** Phông xa của một địa điểm ở một mức đồ hoạ (tất định). */
export function backdropOf(theme: Theme, quality: Quality): Backdrop {
  const key = `${theme}/${quality}`
  const hit = CACHE.get(key)
  if (hit) return hit
  const rng = createRng(theme.length * 7919 + 101 + SALT[theme])
  const c: Ctx = { rng, out: [], wires: [], water: [], theme }
  const D = backdropDetail(quality)
  // hồ sen ở làng như hồ dịch vụ; moong đá giữa đồi núi như hồ núi
  if (theme === 'fee_pond' || theme === 'lotus') feePond(c, quality)
  else if (theme === 'river') river(c, quality)
  else if (theme === 'amazon') amazon(c, quality)
  else mountain(c, quality)
  // đồi xa trong sương (hồ dịch vụ, bến sông, hồ sen): thấp, phía trước cao hơn sau lưng; Amazon: đồng bằng rừng, không đồi
  if (!highland(theme) && theme !== 'amazon') {
    const lowHills = (t: number) => 0.45 + 0.55 * frontness(t)
    ridge(c, 'far hills', 150, 45, 60, theme === 'river' ? 12 : 9, theme === 'river' ? 34 : 26, 56, '#5d7a62', '#7d9682', lowHills)
    if (D.ridges >= 3) ridge(c, 'far hills 2', 260, 60, 70, 22, 48, 48, '#7790a0', '#97a9b3', lowHills)
  }
  const b: Backdrop = { parts: c.out, wires: c.wires, water: c.water, clouds: clouds(createRng(theme.length * 31 + 5 + SALT[theme]), D.clouds, theme), hole: sheetHole(theme) }
  CACHE.set(key, b)
  return b
}

/** Chân của mỗi khối (x, z, bán kính) để kiểm chỗ đặt (audit.ts). Dải núi lấy từng chân trong và đỉnh. */
export function footprints(b: Backdrop): { name: string; x: number; z: number; r: number }[] {
  const out: { name: string; x: number; z: number; r: number }[] = []
  b.parts.forEach((p, i) => {
    const name = `${p.tag} (${p.k} #${i})`
    if (p.k === 'ridge') {
      p.inner.forEach(([x, z], k) => out.push({ name: `${name} inner foot ${k}`, x, z, r: 0.5 }))
      p.top.forEach(([x, z], k) => out.push({ name: `${name} crest ${k}`, x, z, r: 0.5 }))
      p.outer.forEach(([x, z], k) => out.push({ name: `${name} outer foot ${k}`, x, z, r: 0.5 }))
    } else if (p.k === 'patch') p.pts.forEach(([x, z], k) => out.push({ name: `${name} corner ${k}`, x, z, r: 0.05 }))
    else if (p.k === 'streak') p.pts.forEach(([x, , z], k) => out.push({ name: `${name} point ${k}`, x, z, r: p.w / 2 }))
    else if (p.k === 'box' || p.k === 'roof') {
      // bốn góc của khối (đã xoay) và tâm: hộp dài như thanh rào không bị tính thành một vòng tròn to
      const cos = Math.cos(p.ry)
      const sin = Math.sin(p.ry)
      out.push({ name, x: p.x, z: p.z, r: 0.05 })
      for (const [lx, lz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const ax = (lx * p.w) / 2
        const az = (lz * p.d) / 2
        out.push({ name: `${name} corner`, x: p.x + ax * cos + az * sin, z: p.z - ax * sin + az * cos, r: 0.05 })
      }
    }
    else if (p.k === 'blob') out.push({ name, x: p.x, z: p.z, r: p.r * Math.max(1, p.sx) * (p.sy < 0.3 ? 0.3 : 1) })
    else out.push({ name, x: p.x, z: p.z, r: p.r })
  })
  b.wires.forEach((w, i) => w.forEach(([x, , z], k) => out.push({ name: `wire #${i} point ${k}`, x, z, r: 0.05 })))
  return out
}

// ---------------------------------------------------------------- trời theo giờ và thời tiết

/**
 * Bảng màu trời và sương cho cảnh 3D: dùng chung cách chia ngày/hoàng hôn/đêm với mặt cắt 2D (skyPhase,
 * game/crossSection.ts) và cách "trời xám" khi mây, mưa, giông, sương. horizon = màu sương (mặt đất xa, chân đồi
 * và chân vòm trời cùng một màu, nên không thấy mép thế giới). light: hệ số ánh sáng cho phông xa và mây.
 */
export type SkyPalette = {
  phase: 'day' | 'dusk' | 'night'
  zenith: string
  horizon: string
  /** quầng mặt trời, độ đậm (0 = không thấy mặt trời) */
  glow: string
  glowAmt: number
  sunI: number
  ambI: number
  sunColour: string
  cloud: string
  fogNear: number
  fogFar: number
}

const HORIZON: Record<Theme, string> = { fee_pond: '#dfe9ee', river: '#e6ead8', mountain: '#cfdbe0', lotus: '#e2ebe0', quarry: '#d6dcdc', amazon: '#dfe4cf' }

export function skyPalette(theme: Theme, hour: number, weather: WeatherLook): SkyPalette {
  const phase = skyPhase(hour)
  const grey = weather !== 'sunny'
  const dark = weather === 'rain' || weather === 'storm' || weather === 'flood'
  // hồ núi sáng sớm luôn có sương (như trước: tầm nhìn 45 m)
  const misty = weather === 'fog' || (theme === 'mountain' && hour < 8 && phase !== 'night')
  // mưa lũ: mưa nặng hạt, trắng xoá, tầm nhìn ngắn nhất (vẫn thấy bờ bên kia ~40 m)
  const fogFar = misty ? 45 : weather === 'flood' ? 80 : weather === 'storm' ? 90 : weather === 'rain' ? 120 : phase === 'night' ? 200 : 260
  const base = { fogNear: misty ? 12 : 25, fogFar }
  if (phase === 'night') {
    return { phase, zenith: '#050b12', horizon: grey ? '#1a242b' : '#16242e', glow: '#16242e', glowAmt: 0, sunI: 0.05, ambI: 0.09, sunColour: '#9fb0d8', cloud: grey ? '#2a343c' : '#24303c', ...base }
  }
  if (phase === 'dusk') {
    if (grey) return { phase, zenith: '#6e7480', horizon: dark ? '#a49e94' : '#bdb4a6', glow: '#d9b48c', glowAmt: 0.15, sunI: 0.4, ambI: 0.5, sunColour: '#f0c9a0', cloud: '#9d968e', ...base }
    return { phase, zenith: '#5b6f9a', horizon: '#f0c593', glow: '#ffb070', glowAmt: 0.85, sunI: 0.75, ambI: 0.45, sunColour: '#ffc890', cloud: '#f2c7a6', ...base }
  }
  if (grey) {
    const horizon = weather === 'fog' ? '#d3d8d6' : weather === 'storm' ? '#9aa3a6' : weather === 'flood' ? '#a3aaa4' : dark ? '#b7bfbe' : '#c9d0cf'
    return { phase, zenith: dark ? '#7f8a91' : '#93a2ab', horizon, glow: '#ffffff', glowAmt: weather === 'cloudy' ? 0.12 : 0, sunI: dark ? 0.35 : 0.5, ambI: 0.62, sunColour: '#f4f4f0', cloud: dark ? '#9aa1a4' : '#e4e7e7', ...base }
  }
  return { phase, zenith: '#5f9fd0', horizon: HORIZON[theme], glow: '#fff3d6', glowAmt: 0.55, sunI: 1, ambI: 0.55, sunColour: '#fff6e8', cloud: '#ffffff', ...base }
}
