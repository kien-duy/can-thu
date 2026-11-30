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
  }
}

/** Người chơi: Casual_Male, áo và nón lá theo đồ trang trí đang mặc (cosmetics.ts), như hình người câu trong mặt cắt 2D. */
export function playerLook(look: { shirt: string; hat: string; hatRim: string }): CharacterLook {
  return {
    model: 'male',
    colours: { Skin: SKIN, Face: EYES, Belt: BELT, Shirt: look.shirt, Pants: PANTS[0], Hair: HAIR.black },
    nonLa: { hat: look.hat, rim: look.hatRim },
    size: 1,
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
/** Ghế đẩu: rộng 0,55 × sâu 0,5 (theo cỡ người) */
const stoolR = (s: number) => (0.5 * s * 1.1) / 2

/**
 * Chỗ người chơi ngồi [x, z] (gót chân): mép bờ gần, bên trái gốc cần một chút để cần đi sát sườn phải. Mặt nhìn
 * ra hồ (-z), nên ghế dưới hông lùi về phía +z.
 */
export const PLAYER_SPOT = [0.06, 1.12] as const
/** Ghế người chơi: [x, z, bán kính] */
export const PLAYER_STOOL = [PLAYER_SPOT[0], PLAYER_SPOT[1] - SIT_HIP.z * PLAYER_SCALE, stoolR(PLAYER_SCALE)] as const
/** Ghế hàng xóm so với chỗ ngồi (mặt nhìn ra hồ, +z): [lệch z, bán kính] */
export const NPC_STOOL = [SIT_HIP.z * NPC_SCALE, stoolR(NPC_SCALE)] as const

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

/** Đích của một hàng xóm: chỗ ngồi, hoặc ngoài khung hình (bên quán, bên đường về). */
export function npcTarget(where: { kind: 'seat'; slot: number } | { kind: 'stall' } | { kind: 'away' }, stallMapX: number | undefined): { at: Spot; seated: boolean } {
  if (where.kind === 'seat') return { at: NPC_SPOTS[where.slot] ?? NPC_SPOTS[0]!, seated: true }
  const stallSide = (stallMapX ?? 100) < 50 ? -1 : 1
  const side = where.kind === 'stall' ? stallSide : -stallSide
  return { at: [side * OFFSTAGE_X, NPC_LANE_Z], seated: false }
}

/** Lối đi từ chỗ đang đứng tới đích: lùi ra lối đi, đi dọc lối, rồi bước vào chỗ (bỏ các chặng không cần). */
export function walkPath(from: Spot, to: Spot): Spot[] {
  const pts: Spot[] = []
  const near = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05
  for (const p of [[from[0], NPC_LANE_Z], [to[0], NPC_LANE_Z], to] as Spot[]) if (!near(p, pts.at(-1) ?? from)) pts.push(p)
  return pts
}
