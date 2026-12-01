/**
 * Đường đi của sinh vật ghé qua theo tiến độ lượt ghé p (0..1). Hàm thuần: Scene3D.tsx đặt sinh vật theo đây.
 * - Thú có chân hay bơi (trâu, nai, khỉ, vịt, ếch): bài kiểm tra cảnh (audit.ts) lấy mẫu đúng đường này để xem trâu
 *   có đứng dưới nước, nai có đứng mép nước, khỉ có đứng trên bờ không.
 * - Con bay (bướm, chuồn chuồn, cò, bói cá) và đom đóm: flyerPose, fireflyAt.
 * Lúc đứng lại (giữa lượt ghé), con nào cũng nằm trong khung hình của góc ngồi câu (SEAT_EYE nhìn vào seatLook),
 * cả màn ngang lẫn điện thoại cầm dọc, không nằm sau thanh trên, thanh hành động hay khung phao cận cảnh
 * (visitors.test.ts chiếu thử bằng camera thật).
 *
 * Mọi tư thế ở hệ nhìn của chỗ đang ngồi (terrain.ts: người câu ở gần (0, 1,5), hồ trải về z âm). Con bay, vịt, ếch
 * bám theo người câu, phao. Trâu, nai, khỉ ra mép bờ bên kia trước mặt: đường đi vẽ cho mép bờ ở z = FAR_EDGE_DESIGN,
 * rồi dời theo `VisitorAnchor` của chỗ ngồi (terrain.ts visitorAnchor) cho khớp mép bờ thật ở từng x, đứng đúng mặt đất.
 */
import type { PlaceClass } from './layout'
import { FAR_BANK_Y, WATER_Y } from './terrain'

export type Walker = 'buffalo' | 'deer' | 'monkey' | 'duck' | 'frog'
export const WALKERS: readonly Walker[] = ['buffalo', 'deer', 'monkey', 'duck', 'frog']
export const isWalker = (v: string): v is Walker => (WALKERS as readonly string[]).includes(v)

/** Mép bờ bên kia mà đường đi của trâu, nai, khỉ được vẽ cho (hệ nhìn). */
export const FAR_EDGE_DESIGN = -28

/**
 * Neo đường đi vào bờ thật của chỗ đang ngồi: farEdge(x): z của mép bờ bên kia trước mặt tại x; surface(x, z): mặt
 * đất ở đó (hệ nhìn). Không có thì dùng bờ thiết kế (mép thẳng ở FAR_EDGE_DESIGN, mặt bờ FAR_BANK_Y).
 */
export type VisitorAnchor = { farEdge: (x: number) => number; surface: (x: number, z: number) => number }
export const DESIGN_ANCHOR: VisitorAnchor = { farEdge: () => FAR_EDGE_DESIGN, surface: () => FAR_BANK_Y }

/** y: chỗ chân chạm (mặt đất, mặt nước, hay đáy nông khi lội); ry: hướng mặt (đầu model hướng +z). */
export type VisitorPose = { x: number; y: number; z: number; ry: number; action: 'Walk' | 'Idle' | 'Eating' }

/**
 * Chỗ được đứng của từng loài (audit.ts): trâu lội dưới nước ngập nửa chân, nai đi trên bờ xa rồi đứng uống nước
 * ở mép bờ, khỉ trên bờ, vịt bơi giữa hồ, ếch nhảy từ mép bờ gần ra lá sen (đang nhảy nên không kiểm độ cao). r: bán kính thân (m); reach: cách mép nước tối đa (m); still: luật riêng lúc đứng yên (uống nước, ngó).
 */
export const WALKER_RULES: Record<Walker, { cls: PlaceClass; r: number; reach?: number; airborne?: boolean; still?: { cls: PlaceClass; reach?: number } }> = {
  buffalo: { cls: 'water', r: 0.6 },
  deer: { cls: 'land', r: 0.35, still: { cls: 'edge', reach: 0.8 } },
  monkey: { cls: 'land', r: 0.32 },
  duck: { cls: 'water', r: 0.25 },
  // ếch ra ngồi trên lá sen cách mép bờ gần ~4,5 m (FROG_PAD), để góc ngồi câu thấy được
  frog: { cls: 'edge', r: 0.08, reach: 5, airborne: true },
}

/** Đi vào (30% đầu lượt), đứng (uống nước 35–75%), đi ra (20% cuối). */
function phases(p: number) {
  const walkIn = Math.min(1, p / 0.3)
  const walkOut = p > 0.8 ? (p - 0.8) / 0.2 : 0
  const action: VisitorPose['action'] = p < 0.3 || p > 0.8 ? 'Walk' : p > 0.35 && p < 0.75 ? 'Eating' : 'Idle'
  return { walkIn, walkOut, action }
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))
const clamp01 = (u: number) => Math.min(1, Math.max(0, u))
type P3 = readonly [number, number, number]
const mix = (a: P3, b: P3, u: number): [number, number, number] => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]
const headingOf = (a: P3, b: P3) => Math.atan2(b[0] - a[0], b[2] - a[2])

/**
 * Lá sen ếch ra ngồi: trước mặt người câu, bên phải đường dây (ngoài hành lang dây và phao của audit.ts), trên mặt
 * nước. Ếch nhảy ra từ bờ gần bên phải chân người câu (FROG_FROM) và nhảy về bờ xa hơn về bên phải (FROG_TO), không
 * bao giờ cắt ngang dây.
 */
export const FROG_PAD: P3 = [1.3, WATER_Y + 0.02, -3.4]
const FROG_FROM: P3 = [1.8, 0.2, 1.2]
const FROG_TO: P3 = [2.4, 0.2, 1.2]
const FROG_HOPS = 4

/** n cú nhảy từ a tới b theo u (0..1): mỗi cú một đường vồng, chạm đất giữa các cú. */
function hops(a: P3, b: P3, u: number, n: number, height: number): [number, number, number] {
  const k = Math.min(n - 1e-9, u * n)
  const i = Math.floor(k)
  const f = k - i
  const pos = mix(a, b, (i + ease(f)) / n)
  pos[1] += Math.sin(Math.PI * f) * height
  return pos
}

/** Tư thế ở tiến độ p (0..1). */
export function visitorPose(kind: Walker, p: number, anchor: VisitorAnchor = DESIGN_ANCHOR): VisitorPose {
  const { walkIn, walkOut, action } = phases(p)
  /** dời theo mép bờ thật ở x này */
  const far = (x: number, z: number) => z + anchor.farEdge(x) - FAR_EDGE_DESIGN
  switch (kind) {
    case 'duck':
      // bơi chậm trên mặt hồ bên trái đường dây (không vào hành lang dây và phao), đủ gần để thấy
      return { x: -4.2 + p * 3, y: WATER_Y + 0.05, z: -13, ry: Math.PI / 2, action: 'Walk' }
    case 'frog': {
      // nhảy từ bờ gần ra lá sen, ngồi đó (ngó quanh một cú), rồi nhảy về bờ
      if (p < 0.3) {
        const [x, y, z] = hops(FROG_FROM, FROG_PAD, p / 0.3, FROG_HOPS, 0.3)
        return { x, y, z, ry: headingOf(FROG_FROM, FROG_PAD), action: 'Walk' }
      }
      if (p <= 0.8) {
        const turn = clamp01((p - 0.52) / 0.06)
        const y = FROG_PAD[1] + Math.sin(Math.PI * turn) * 0.12
        // quay mặt về phía người câu rồi ngó sang trái (về phía phao)
        return { x: FROG_PAD[0], y, z: FROG_PAD[2], ry: lerp(0, -0.7, ease(turn)), action: 'Idle' }
      }
      const [x, y, z] = hops(FROG_PAD, FROG_TO, (p - 0.8) / 0.2, FROG_HOPS, 0.3)
      return { x, y, z, ry: headingOf(FROG_PAD, FROG_TO), action: 'Walk' }
    }
    case 'buffalo': {
      // từ ngoài khúc sông lội chéo vào gần bờ xa trước mặt, đứng ngập nửa chân, rồi lội ra (luôn ở dưới nước)
      const x = 6 - walkIn * 5 + walkOut * 5
      const z = -27 + walkIn * 2 - walkOut * 2
      return { x, y: -0.35, z: far(x, z), ry: p > 0.8 ? Math.atan2(5, -2) : Math.atan2(-5, 2), action }
    }
    case 'deer': {
      // từ bìa rừng bờ xa đi ra mép bờ trước mặt (giữa hai chỗ ngồi của hàng xóm), cúi uống nước, rồi quay vào rừng
      const x = 4.5 - walkIn * 3 + walkOut * 3
      const z = -30.6 + walkIn * 2.2 - walkOut * 2.2
      const zz = far(x, z)
      return { x, y: anchor.surface(x, zz), z: zz, ry: p > 0.8 ? Math.atan2(3, -2.2) : Math.atan2(-3, 2.2), action }
    }
    case 'monkey': {
      // khỉ (hình khối) chạy ra mép bờ xa ngó rồi chạy vào (giữa hai chỗ ngồi hàng xóm x = -6 và -1,5)
      const z = -30.5 + walkIn * 1.7 - walkOut * 1.7
      const zz = far(-3.8, z)
      return { x: -3.8, y: anchor.surface(-3.8, zz), z: zz, ry: 0, action }
    }
  }
}

// ---------------------------------------------------------------- con bay

export type Flyer = 'butterfly' | 'dragonfly' | 'bird' | 'kingfisher'
export const FLYERS: readonly Flyer[] = ['butterfly', 'dragonfly', 'bird', 'kingfisher']
export const isFlyer = (v: string): v is Flyer => (FLYERS as readonly string[]).includes(v)

/**
 * x, y, z: tâm thân; ry: hướng mặt (đầu hướng +z như thú); flap: biên độ vỗ cánh (0 = cánh xếp, đang đậu hay đứng);
 * pitch: chúc đầu xuống (bói cá lao), rad; dip: cò cúi mổ (0..1).
 */
export type FlyerPose = { x: number; y: number; z: number; ry: number; flap: number; pitch: number; dip: number }

/**
 * Khỉ (hình khối, Scene3D MonkeyBody) vẽ to hơn khỉ thật chừng này lần: chỉ ra được mép bờ bên kia (~30 m), vì mọi chỗ
 * đất gần hơn (bờ bên, bờ gần) đều nằm ngoài khung hình góc ngồi câu (visitors.test.ts).
 */
export const MONKEY_SCALE = 1.8

/** Cỡ vẽ (bội số so với cỡ thật trong LOOKS của Scene3D) để nhìn thấy được từ góc ngồi câu, vẫn còn hợp lý. */
export const FLYER_SCALE: Record<Flyer | 'frog', number> = { butterfly: 1.6, dragonfly: 1.7, kingfisher: 1.6, bird: 1, frog: 1.6 }

/** Chuồn chuồn đảo quanh phao: các chỗ dừng (so với phao), bay vụt từ chỗ này sang chỗ kia. */
const DART: readonly P3[] = [
  [-0.7, 0.55, 1.2],
  [0.5, 0.4, 0.6],
  [-0.2, 0.7, 0.2],
  [0.6, 0.6, 1.4],
  [0, 0.45, 0.8],
]

/**
 * Tư thế con bay ở tiến độ p, `el` giây đồng hồ cảnh (rung rinh, vỗ cánh), `floatZ`: phao đang nằm ở z này (chưa
 * quăng thì giữa tầm quăng của địa điểm, như seatLook). Vào 25% đầu lượt, ra 20% cuối.
 */
export function flyerPose(kind: Flyer, p: number, el: number, floatZ: number): FlyerPose {
  const inU = ease(clamp01(p / 0.25))
  const outU = ease(clamp01((p - 0.8) / 0.2))
  switch (kind) {
    case 'butterfly': {
      // từ bên trái bay chập chờn vào, lượn số 8 quanh khoảng giữa ngọn cần và phao, rồi bay lên phía phải
      const c: P3 = [0.15, 1.0, -3.2]
      const loop: [number, number, number] = [c[0] + Math.sin(el * 0.9) * 0.5, c[1] + Math.sin(el * 1.8) * 0.22 + Math.sin(el * 7) * 0.04, c[2] + Math.cos(el * 0.9) * 0.4]
      const from = mix([-2.6, 1.5, -1.2], loop, inU)
      const pos = mix(from, [2.8, 2.6, -2.2], outU)
      return { x: pos[0], y: pos[1], z: pos[2], ry: Math.cos(el * 0.9) > 0 ? Math.PI / 2 : -Math.PI / 2, flap: 1, pitch: 0, dip: 0 }
    }
    case 'dragonfly': {
      // từ bên phải vụt vào, đảo giữa vài chỗ trên phao (dừng lơ lửng, vụt sang chỗ khác), rồi vụt lên trái
      const n = DART.length
      const k = (el / 1.6) % n
      const i = Math.floor(k)
      const f = clamp01((k - i - 0.7) / 0.3) // 70% thời gian đứng yên, 30% vụt sang chỗ kế
      const a = DART[i]!
      const b = DART[(i + 1) % n]!
      const off = mix(a, b, ease(f))
      const here: [number, number, number] = [0.2 + off[0], off[1] + Math.sin(el * 9) * 0.015, floatZ + off[2]]
      const from = mix([3.2, 1.6, floatZ + 2.5], here, inU)
      const pos = mix(from, [-3, 2.4, floatZ + 1], outU)
      return { x: pos[0], y: pos[1], z: pos[2], ry: f > 0 && f < 1 ? headingOf(a, b) : -Math.PI / 2, flap: 1, pitch: 0, dip: 0 }
    }
    case 'kingfisher': {
      // bay thấp từ trái vào, lượn lơ lửng trên chỗ gần phao, lao thẳng xuống nước bắt cá rồi vọt lên, bay ra phải
      const hover: P3 = [1.1, 1.6, floatZ + 2.5]
      const from = mix([-7, 2.6, floatZ - 1], hover, inU)
      let pos = mix(from, [7, 3, floatZ - 2], outU)
      let pitch = 0
      if (p > 0.45 && p < 0.65) {
        const k = (p - 0.45) / 0.2
        pos = [hover[0], hover[1] - Math.sin(k * Math.PI) * (hover[1] + 0.2), hover[2]]
        pitch = k < 0.5 ? 1.3 : -0.6
      }
      const heading = p < 0.25 ? Math.PI / 2 : p > 0.8 ? Math.PI / 2 : -Math.PI / 2
      return { x: pos[0], y: pos[1], z: pos[2], ry: heading, flap: p > 0.47 && p < 0.55 ? 0 : 1, pitch, dip: 0 }
    }
    case 'bird': {
      // cò lượn từ trên cao bên trái sà xuống lội chỗ nước nông trước mặt, cúi mổ vài lần, rồi vỗ cánh bay lên phải
      const stand: P3 = [-0.5, 0.48, -5]
      const pos = mix(mix([-9, 4, -10], stand, inU), [8, 4.5, -12], outU)
      const standing = p >= 0.25 && p <= 0.8
      const peck = standing ? Math.max(0, Math.sin(el * 1.3) * 1.6 - 0.6) : 0
      const ry = p < 0.25 ? headingOf([-9, 4, -10], stand) : p > 0.8 ? headingOf(stand, [8, 4.5, -12]) : 0.4 + Math.sin(el * 0.25) * 0.5
      return { x: pos[0], y: pos[1], z: pos[2], ry, flap: standing ? 0 : 1, pitch: 0, dip: Math.min(1, peck) }
    }
  }
}

/** Đom đóm thứ i (0..n-1) ở giây el: lập loè trên mặt nước trước mặt, xa gần khác nhau, luôn trong góc nhìn ngồi câu. */
export function fireflyAt(i: number, el: number): { x: number; y: number; z: number; glow: number } {
  const z = -2.2 - (i % 8) * 1.25 - Math.sin(el * 0.21 + i) * 0.4
  const reach = 0.5 + (-z - 2) * 0.22 // xa thì khung rộng hơn
  return {
    x: 0.45 + Math.sin(el * 0.7 + i * 1.7) * reach,
    y: 0.55 + Math.sin(el * 1.3 + i * 2) * 0.35 + (i % 3) * 0.15,
    z,
    glow: 0.35 + 0.65 * Math.abs(Math.sin(el * 2 + i)),
  }
}
