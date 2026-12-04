/**
 * Quán nước ven hồ trong cảnh 3D: mái bạt bốn cột, tủ kính bánh mì làm quầy (trên quầy bánh mì, ngô luộc), xô đá,
 * chồng ghế nhựa, bàn thấp có ly trà đá, hai ghế nhựa cho khách. Quán đứng sau lối đi quanh hồ, quay mặt ra hồ, ở chỗ
 * của nó trong hình hồ (terrain.ts, cũng là chỗ trên sơ đồ hồ): hàng xóm "ra quán" đi tới đây ngồi (walkways.ts, people3d.tsx).
 * Bố cục dựng trong hệ của quán (tâm quán ở gốc, mặt trước quay về +z); `stallFor` đặt nó vào hệ hồ.
 *
 * Hàm thuần (không đụng three): Scene3D.tsx dựng hình từ đây, bài kiểm tra cảnh (audit.ts) kiểm cùng các số này.
 * Quán đặt phóng to như hàng xóm ở bờ xa (NPC_SCALE), cho cân với người ngồi.
 */
import type { PropId } from './models'
import { NPC_SCALE, STOOL_Z, stoolSize } from './people'
import { FAR_BANK_Y, IDENTITY, lakeOf, type Pose, type Theme, toLake, toView } from './terrain'
/** Mái bạt: rộng (x) × sâu (z), cao mép trước, mép sau; cột ở bốn góc. */
export const TARP = { w: 4.4, d: 3.2, front: 2.4, back: 2.8, pole: 0.045 } as const
/** Vùng dọn trống cho quán (so với tâm): cây, bụi, gốc cây trong vùng này bị bỏ (layout.ts). Rộng hơn mái để tán cây không đâm qua bạt. */
export const STALL_CLEAR = { x: 2.9, zFront: 1.8, zBack: -3.0 } as const

/** Ghế nhựa của quán: cỡ ghế hàng xóm (NPC_SCALE), cùng hình ghế trong rig.ts. */
export const STALL_STOOL = stoolSize(NPC_SCALE)
export const STALL_STOOL_R = Math.hypot(STALL_STOOL.w, STALL_STOOL.d) / 2

/** Bàn thấp: tâm (so với tâm quán), cao, rộng, sâu (m). */
export const STALL_TABLE = { x: 0.3, z: 0.35, h: 0.45, w: 1.15, d: 0.62 } as const

/** Một đồ vật bằng model. size: khối bao muốn có [rộng x, cao, sâu z] (m); look: bảng màu riêng (kit.tsx PROP_LOOKS). */
export type PropPlacement = { m: PropId; x: number; y: number; z: number; ry: number; size: readonly [number, number, number] | number; look?: string; tag?: string }

/** Ghế khách: chỗ ghế (so với tâm quán) và hướng mặt (ry, quanh trục đứng; 0 = nhìn ra hồ). */
const SEATS_LOCAL = [
  { x: STALL_TABLE.x - STALL_TABLE.w / 2 - STALL_STOOL.w / 2 - 0.08, z: STALL_TABLE.z, ry: Math.PI / 2 }, // bên trái bàn, quay vào bàn
  { x: STALL_TABLE.x + STALL_TABLE.w / 2 + STALL_STOOL.w / 2 + 0.08, z: STALL_TABLE.z, ry: -Math.PI / 2 }, // bên phải bàn
] as const

export interface StallSeat {
  /** tâm ghế (thế giới) */
  stool: readonly [number, number]
  /** gót chân người ngồi (gốc của CharacterRig) */
  heel: readonly [number, number]
  ry: number
}

export interface StallLayout {
  /** hệ của quán trong hệ chứa nó (IDENTITY: bố cục gốc của quán) */
  pose: Pose
  cx: number
  cz: number
  y: number
  poles: readonly (readonly [number, number])[]
  seats: readonly StallSeat[]
  /** chồng ghế nhựa sau quầy: tâm và số ghế */
  stack: { x: number; z: number; n: number }
  props: PropPlacement[]
  /** bóng đèn dưới mái (thế giới) */
  bulb: readonly [number, number, number]
}

/** Bố cục quán trong hệ của quán: tâm ở gốc, mặt trước (phía hồ) quay về +z. */
export function stallLayout(): StallLayout {
  const cx = 0
  const cz = 0
  const y = FAR_BANK_Y
  const P = (m: PropId, x: number, dy: number, z: number, size: PropPlacement['size'], ry = 0, look?: string, tag?: string): PropPlacement => ({ m, x: cx + x, y: y + dy, z: cz + z, ry, size, ...(look ? { look } : {}), ...(tag ? { tag } : {}) })
  const counterTop = 0.95
  const T = STALL_TABLE
  const props: PropPlacement[] = [
    // quầy: tủ kính bánh mì, quay ra trước
    P('display_bread', -0.7, 0, -1.0, [1.33, counterTop, 1.1], 0, 'counter', 'counter'),
    // trên quầy: bánh mì, ngô luộc
    P('baguette', -1.05, counterTop, -1.05, 0.12, 0.25, undefined, 'on counter'),
    P('baguette', -0.75, counterTop, -0.9, 0.12, -0.15, undefined, 'on counter'),
    P('corn', -0.35, counterTop, -1.1, 0.2, 0.6, undefined, 'on counter'),
    P('corn', -0.2, counterTop, -0.9, 0.18, 2.1, undefined, 'on counter'),
    // xô đá cạnh quầy
    P('bucket', 0.6, 0, -1.05, 0.55, 0.4, 'ice-bucket', 'ice bucket'),
    // bàn thấp và ba ly trà đá
    P('table', T.x, 0, T.z, [T.w, T.h, T.d], 0, undefined, 'low table'),
    P('glass', T.x - 0.25, T.h, T.z - 0.08, 0.15, 0, 'tra-da', 'on table'),
    P('glass', T.x + 0.2, T.h, T.z + 0.1, 0.15, 0, 'tra-da', 'on table'),
    P('glass', T.x + 0.02, T.h, T.z - 0.15, 0.15, 0, 'tra-da', 'on table'),
  ]
  const poles = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [cx + (sx * (TARP.w - 0.2)) / 2, cz + (sz * (TARP.d - 0.2)) / 2] as const))
  const seats = SEATS_LOCAL.map((s) => {
    const stool = [cx + s.x, cz + s.z] as const
    // ghế ở sau gót chân STOOL_Z (đơn vị model, âm): gót = ghế + hướng mặt × |STOOL_Z| × cỡ
    const back = -STOOL_Z * NPC_SCALE
    return { stool, heel: [stool[0] + Math.sin(s.ry) * back, stool[1] + Math.cos(s.ry) * back] as const, ry: s.ry }
  })
  return { pose: IDENTITY, cx, cz, y, poles, seats, stack: { x: cx + 1.6, z: cz - 1.0, n: 3 }, props, bulb: [cx, y + TARP.front - 0.25, cz] }
}

/** Đặt bố cục gốc của quán vào hệ hồ theo `pose`. */
export function placeStall(local: StallLayout, pose: Pose): StallLayout {
  const P = (x: number, z: number) => toLake(pose, x, z)
  const [cx, cz] = P(local.cx, local.cz)
  const [sx, sz] = P(local.stack.x, local.stack.z)
  const [bx, bz] = P(local.bulb[0], local.bulb[2])
  return {
    pose,
    cx,
    cz,
    y: local.y,
    poles: local.poles.map(([x, z]) => P(x, z)),
    seats: local.seats.map((s) => ({ stool: P(...s.stool), heel: P(...s.heel), ry: s.ry + pose.ry })),
    stack: { x: sx, z: sz, n: local.stack.n },
    props: local.props.map((p) => {
      const [x, z] = P(p.x, p.z)
      return { ...p, x, z, ry: p.ry + pose.ry }
    }),
    bulb: [bx, local.bulb[1], bz],
  }
}

const PLACED = new Map<Theme, StallLayout | null>()
/** Hệ của quán trong hệ hồ (null: địa điểm không có quán). */
export const stallPose = (theme: Theme): Pose | null => lakeOf(theme).stall
/** Bố cục quán của địa điểm có theme này, trong hệ hồ (null: không có quán). */
export function stallFor(theme: Theme): StallLayout | null {
  if (!PLACED.has(theme)) {
    const pose = stallPose(theme)
    PLACED.set(theme, pose ? placeStall(stallLayout(), pose) : null)
  }
  return PLACED.get(theme)!
}

/** Điểm (x, z) (cùng hệ với bố cục `s`) nằm trong vùng dọn trống của quán. */
export function inStallClear(s: StallLayout, x: number, z: number, r = 0) {
  const [lx, lz] = toView(s.pose, x, z)
  return lx + r > -STALL_CLEAR.x && lx - r < STALL_CLEAR.x && lz + r > STALL_CLEAR.zBack && lz - r < STALL_CLEAR.zFront
}

/** Màu mái bạt theo địa điểm: bạt xanh hồ dịch vụ, bạt cam bến sông, bạt xanh rêu hồ núi. */
export const TARP_COLOUR: Record<Theme, string> = { fee_pond: '#2f6fa8', river: '#c8642c', mountain: '#4a7a5a', lotus: '#b5527a', quarry: '#8a6a3a', amazon: '#4a6a3a' }

/** Món mua ở quán theo hình trên thẻ món (stall.json `icon`): model Kenney, cỡ (m, chiều cao), góc xoay. Để trên nắp thùng đá cạnh ghế người chơi. */
export const SNACK_MODEL: Record<string, { m: PropId; size: number; ry: number }> = {
  glass: { m: 'glass', size: 0.12, ry: 0 },
  cup: { m: 'cup_tea', size: 0.09, ry: 2.4 },
  corn: { m: 'corn', size: 0.16, ry: 0.5 },
  bread: { m: 'baguette', size: 0.08, ry: 0.4 },
}
