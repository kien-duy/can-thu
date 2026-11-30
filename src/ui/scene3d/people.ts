/**
 * Người trong cảnh 3D: hàng xóm mặc gì, dùng model nào, đội nón lá hay không, đứng ngồi chỗ nào, đi lối nào.
 * Hàm thuần (không đụng three) để test được; scene3d/people3d.tsx dựng hình từ đây.
 *
 * Model gốc (Quaternius) mặt và da đen tuyền, nên mọi vật liệu đều tô lại: da nâu ấm, mắt (Face) sẫm, tóc đen
 * hoặc nâu sẫm (bạc cho người lớn tuổi), áo theo màu áo của hàng xóm trong locations.json, quần theo bảng dưới.
 */
import type { Npc } from '../../content'
import type { Theme } from './layout'
import type { CharacterId } from './models'

/** Tên vật liệu trong file model (Casual_Bald không có Hair). */
export type CharacterPart = 'Skin' | 'Shirt' | 'Pants' | 'Belt' | 'Face' | 'Hair'

export interface CharacterLook {
  model: CharacterId
  /** màu theo tên vật liệu, chưa pha theo cảnh */
  colours: Record<CharacterPart, string>
  /** nón lá: màu lá và màu vành, hoặc null nếu không đội */
  nonLa: { hat: string; rim: string } | null
  /** so với người lớn (trẻ con nhỏ hơn) */
  size: number
  /** màu ghế nhựa (người chơi: đồ trang trí "Ghế" đè lên) */
  stool: string
}

export const SKIN = '#b98058'
/** Mắt, lông mày: đủ sẫm để nổi trên nền da nâu */
export const EYES = '#22170f'
const BELT = '#3a2c20'
const HAIR = { black: '#1f1b18', brown: '#3b2a1f', grey: '#8f8c86' } as const

/** Quần: màu vải sẫm, mỗi người một màu (theo id) để hai người cùng model vẫn khác nhau. */
const PANTS = ['#3a3f4a', '#4d4136', '#2f3d3a', '#5a5246', '#3d4a5c', '#4a4a3a', '#5c463a'] as const

/**
 * Vai của từng hàng xóm: model hợp với tên gọi (chú, cô, ông, cu...), tóc theo tuổi.
 * Người không có trong bảng (thêm vào content sau này) thì chọn theo id, vẫn tất định.
 */
const CAST: Record<string, { model: CharacterId; hair: keyof typeof HAIR; size?: number }> = {
  chu_tu: { model: 'male2', hair: 'brown' },
  co_hanh: { model: 'female', hair: 'brown' },
  anh_bay: { model: 'male', hair: 'black' },
  ong_sau: { model: 'bald', hair: 'grey' },
  be_ti: { model: 'male', hair: 'black', size: 0.78 },
  bac_lam: { model: 'male2', hair: 'grey' },
  chi_mai: { model: 'female', hair: 'black' },
}
/** Ghế của hàng xóm: nhựa đỏ, nhựa xanh, gỗ sáng màu */
const STOOLS = ['#c8352c', '#2f6fa8', '#c49a62'] as const
const MODEL_ORDER: readonly CharacterId[] = ['male', 'male2', 'bald', 'female']

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
const toHex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`
/** độ sáng HSL (0..1) */
export const lightness = (hex: string) => {
  const c = rgb(hex)
  return (Math.max(...c) + Math.min(...c)) / 2
}
export const mixHex = (a: string, b: string, k: number) => {
  const x = rgb(a)
  const y = rgb(b)
  return toHex(x.map((v, i) => v + (y[i]! - v) * k))
}
const darker = (hex: string, k: number) => mixHex(hex, '#000000', k)

/** Màu nón trong content sáng như lá cọ phơi (nón lá); màu sẫm (mũ vải, mũ kiểm lâm) thì không đội nón lá. */
export const wearsNonLa = (hatColour: string) => lightness(hatColour) >= 0.55

export function npcLook(npc: Pick<Npc, 'id' | 'shirt' | 'hat'>): CharacterLook {
  const h = hash(npc.id)
  const cast = CAST[npc.id] ?? { model: MODEL_ORDER[h % MODEL_ORDER.length]!, hair: (['black', 'brown', 'black'] as const)[(h >>> 4) % 3]! }
  return {
    model: cast.model,
    colours: { Skin: SKIN, Face: EYES, Belt: BELT, Shirt: npc.shirt, Pants: PANTS[(h >>> 8) % PANTS.length]!, Hair: HAIR[cast.hair] },
    nonLa: wearsNonLa(npc.hat) ? { hat: npc.hat, rim: darker(npc.hat, 0.3) } : null,
    size: cast.size ?? 1,
    stool: STOOLS[(h >>> 12) % STOOLS.length]!,
  }
}

/** Người chơi: Casual_Male, áo và nón lá theo đồ trang trí đang mặc (cosmetics.ts), như hình người câu trong mặt cắt 2D. */
export function playerLook(look: { shirt: string; hat: string; hatRim: string }): CharacterLook {
  return {
    model: 'male',
    colours: { Skin: SKIN, Face: EYES, Belt: BELT, Shirt: look.shirt, Pants: PANTS[0], Hair: HAIR.black },
    nonLa: { hat: look.hat, rim: look.hatRim },
    size: 1,
    stool: STOOL_RED,
  }
}

/** Mỗi cảnh pha nhẹ mọi màu về một tông chung, để áo quần không chói hơn cây cỏ đã tô lại (kit.tsx). */
const SCENE_TONE: Record<Theme, string> = { fee_pond: '#7d8a6a', river: '#8a8462', mountain: '#6e7a78' }
export const sceneColour = (hex: string, theme: Theme) => mixHex(hex, SCENE_TONE[theme], 0.14)

// ---------------------------------------------------------------- cỡ người, ghế, chỗ người chơi

/** Model cao ~3,1 đơn vị (đầu to kiểu chibi). Hàng xóm ở bờ xa ~30 m nên phóng lên cỡ người cao 2 m cho dễ thấy, như hình khối cũ. */
export const NPC_SCALE = 0.645
/** Người chơi ở gần (góc rộng): cỡ thật hơn, thấp để tay với tới cần đang cắm ở bờ. */
export const PLAYER_SCALE = 0.45
/** Trong tư thế ngồi (khung cuối SitDown), hông ở cao 0,569 và lùi 0,42 đơn vị so với gót chân: ghế đặt dưới hông. */
export const SIT_HIP = { y: 0.569, z: -0.42 } as const

/**
 * Tư thế ngồi câu chỉnh thêm lên khung cuối SitDown (scene3d/pose.ts), đơn vị của model (gót chân ở gốc, mặt nhìn +z):
 * drop: hạ hông xuống ghế thấp; lean: lưng cúi về phía trước (radian, từ hông tới cổ); roll: nghiêng người sang phải (về phía cần); lookUp: cổ ngẩng lại cho
 * mắt nhìn ra phao; footZ: bàn chân đặt trước mặt, cách gót chân gốc chừng này; splay: hai gối mở ra (×);
 * fistL, fistR: nắm tay đưa tới chỗ này (cả cánh tay xoay quanh vai, khuỷu tay ra trước): tay trái đặt hờ
 * trên gối trái, tay phải trước gối phải (người chơi còn xoay tiếp tới trục cần).
 */
export const SEATED = {
  drop: 0.14,
  lean: 0.42,
  roll: 0.14,
  lookUp: 0.45,
  footZ: 0.15,
  splay: 1.15,
  fistL: [0.32, 0.7, 0.02],
  fistR: [-0.36, 0.72, 0.12],
} as const
/** Mặt ghế: dưới mông (thấp hơn xương hông đã hạ ~0,09 đơn vị), đơn vị model */
export const SEAT_TOP = SIT_HIP.y - SEATED.drop - 0.09
/** Bàn chân trong tư thế ngồi câu, đơn vị model: gót và mũi chân (z) so với gốc */
export const SEATED_FEET = { heel: SEATED.footZ - 0.25, toe: SEATED.footZ + 0.1, x: 0.36 } as const

/**
 * Ghế nhựa đỏ thấp (ghế đẩu nhựa quán cóc), theo cỡ người s (= scale của model): mặt ghế rộng hơn hông
 * (hông và đùi ~0,8 đơn vị) để nhìn từ trước, từ bên đều thấy ghế lòi ra hai bên. Mét.
 */
export const stoolSize = (s: number) => ({ w: 1.15 * s, d: 0.75 * s, h: SEAT_TOP * s })
/** Tâm ghế (z, đơn vị model): dưới mông, lùi sau xương hông một chút để mép trước ghế không chạm bắp chân */
export const STOOL_Z = SIT_HIP.z - 0.05
/** bán kính chân ghế (nửa đường chéo) */
const stoolR = (s: number) => Math.hypot(stoolSize(s).w, stoolSize(s).d) / 2
export const STOOL_RED = STOOLS[0]

/**
 * Chỗ người chơi ngồi [x, z] (gót chân trong tư thế gốc của SitDown): lùi vào bờ để bàn chân đặt trước mặt vẫn
 * cách mép bờ gần (z = 1) hơn 0,35 m. Mặt nhìn ra hồ (-z), nên ghế dưới hông lùi về phía +z.
 *
 * Cần (ROD trong layout.ts) đứng yên; người lùi vào thì xa cần hơn, nên chỗ ngồi chọn sao cho vai phải vẫn với tới
 * trục cần (tay phải nắm được cần) mà ghế không chạm gốc cần: ngồi sát trái gốc cần một chút và xoay người
 * PLAYER_YAW về phía tay phải (phía cần). people.test.ts kiểm cả hai điều này trên model thật.
 */
export const PLAYER_SPOT = [0.04, 1.5] as const
/** Người chơi xoay về phía tay phải (radian, quanh trục đứng) so với nhìn thẳng ra hồ */
export const PLAYER_YAW = 0.08
/** Điểm (x, z) trong hệ người chơi (đơn vị model: x sang trái, z ra trước mặt) ra toạ độ thế giới [x, z] */
export function playerPoint(lx: number, lz: number, s = PLAYER_SCALE): [number, number] {
  const a = Math.PI + PLAYER_YAW // mặt nhìn -z, xoay thêm về phía tay phải
  return [PLAYER_SPOT[0] + s * (lx * Math.cos(a) + lz * Math.sin(a)), PLAYER_SPOT[1] + s * (-lx * Math.sin(a) + lz * Math.cos(a))]
}
/** Ghế người chơi: [x, z, bán kính] */
export const PLAYER_STOOL = [...playerPoint(0, STOOL_Z), stoolR(PLAYER_SCALE)] as const
/** Bàn chân người chơi (thế giới) trong tư thế ngồi câu: gót và mũi chân hai bên [x, z] */
export const PLAYER_FEET: readonly (readonly [number, number])[] = [-1, 1].flatMap((side) => [SEATED_FEET.heel, SEATED_FEET.toe].map((z) => playerPoint(side * SEATED_FEET.x, z)))
/** Bốn chân ghế người chơi (thế giới) [x, z] */
export const PLAYER_STOOL_LEGS: readonly (readonly [number, number])[] = [-1, 1].flatMap((sx) =>
  [-1, 1].map((sz) => playerPoint((sx * stoolSize(PLAYER_SCALE).w * 0.48) / PLAYER_SCALE, STOOL_Z + (sz * stoolSize(PLAYER_SCALE).d * 0.48) / PLAYER_SCALE)),
)
/** Ghế hàng xóm so với chỗ ngồi (mặt nhìn ra hồ, +z): [lệch z, bán kính] */
export const NPC_STOOL = [STOOL_Z * NPC_SCALE, stoolR(NPC_SCALE)] as const

// ---------------------------------------------------------------- chỗ đứng, lối đi ở bờ xa

/** Chỗ ngồi của hàng xóm ở bờ xa (theo thứ tự chỗ ngồi trong locations.json). Hai chỗ đầu thấy được cả khi cầm dọc. */
export const NPC_SPOTS: readonly (readonly [number, number])[] = [
  [-6, -28.6],
  [7, -28.6],
  [-14, -28.4],
  [15, -28.4],
  [-1.5, -28.8],
]
/** Lối đi sau lưng các chỗ ngồi: đổi chỗ, ra quán, về nhà thì đi theo lối này, không đi xuyên qua người đang ngồi. */
export const NPC_LANE_Z = -29.7
/** Ra quán hoặc về nhà: đi khuất khỏi khung hình (cả góc rộng) về phía quán hoặc phía ngược lại. */
export const OFFSTAGE_X = 36
export const NPC_WALK_SPEED = 1.3 // m/s

export type Spot = readonly [number, number]

/**
 * Đích của một hàng xóm: chỗ ngồi câu, ghế ở quán nước (`stallSeat`: ghế còn trống ở quán trong cảnh, scene3d/stall.ts),
 * hoặc ngoài khung hình (bên quán khi quán hết ghế, bên đường về). ry: hướng mặt khi ngồi (0 = nhìn ra hồ);
 * atStall: ngồi ở quán (cất cần, ngồi ghế của quán).
 */
export function npcTarget(
  where: { kind: 'seat'; slot: number } | { kind: 'stall' } | { kind: 'away' },
  stallMapX: number | undefined,
  stallSeat?: { heel: Spot; ry: number },
): { at: Spot; seated: boolean; ry?: number; atStall?: boolean } {
  if (where.kind === 'seat') return { at: NPC_SPOTS[where.slot] ?? NPC_SPOTS[0]!, seated: true }
  if (where.kind === 'stall' && stallSeat) return { at: stallSeat.heel, seated: true, ry: stallSeat.ry, atStall: true }
  const stallSide = (stallMapX ?? 100) < 50 ? -1 : 1
  const side = where.kind === 'stall' ? stallSide : -stallSide
  return { at: [side * OFFSTAGE_X, NPC_LANE_Z], seated: false }
}

/**
 * Đi tiếp `step` mét dọc lối `path` (bỏ dần các điểm đã tới, sửa thẳng vào mảng) từ `pos`. Trả về chỗ mới và hướng
 * đi (radian quanh trục đứng, null nếu không nhích). Đi chưa tới điểm kế thì dừng hẳn ở đó: trước đây phần bước còn
 * lại tính bằng `step - dist * (step / dist)` có khi ra một số dương cực nhỏ (sai số dấu phẩy động) thay vì 0, vòng
 * lặp cứ thế chạy mãi và treo cả trang khi một hàng xóm đang đi.
 */
export function walkAlong(pos: readonly [number, number], path: Spot[], step: number): { pos: [number, number]; heading: number | null } {
  let [x, z] = pos
  let heading: number | null = null
  let left = step
  while (path.length && left > 0) {
    const [px, pz] = path[0]!
    const dx = px - x
    const dz = pz - z
    const dist = Math.hypot(dx, dz)
    if (dist > 1e-4) heading = Math.atan2(dx, dz)
    if (dist <= left) {
      // tới điểm này, đi tiếp phần còn lại sang điểm sau
      x = px
      z = pz
      left -= dist
      path.shift()
    } else {
      x += (dx / dist) * left
      z += (dz / dist) * left
      left = 0
    }
  }
  return { pos: [x, z], heading }
}

/** Lối đi từ chỗ đang đứng tới đích: lùi ra lối đi, đi dọc lối, rồi bước vào chỗ (bỏ các chặng không cần). */
export function walkPath(from: Spot, to: Spot): Spot[] {
  const pts: Spot[] = []
  const near = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05
  for (const p of [[from[0], NPC_LANE_Z], [to[0], NPC_LANE_Z], to] as Spot[]) if (!near(p, pts.at(-1) ?? from)) pts.push(p)
  return pts
}
