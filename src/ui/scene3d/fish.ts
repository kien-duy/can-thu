/**
 * Cá vớt lên trong cảnh 3D: loài nào dùng model nào (theo dáng thân), tô màu gì, dài bao nhiêu theo cân nặng, và
 * đường nhấc cá từ mặt nước lên treo dưới ngọn cần. Hàm thuần (không đụng three); scene3d/fish3d.tsx dựng hình.
 *
 * Chỉ hiện khi đã có kết quả (pha `result`, cá lên bờ): lúc đang kéo, cảnh 3D chỉ có vệt bọt nước, không lộ loài
 * (như mặt cắt 2D chỉ vẽ bóng cá; lời báo kết quả mới nói cá gì).
 */
import { type Species, SPECIES } from '../../content'
import { FISH_MODELS, PROP_MODELS } from './models'

/**
 * Dáng thân: `deep` thân cao, bầu (rô phi, điêu hồng, diếc, rô đồng: model Fish3 của Quaternius); `disc` thân dẹp
 * tròn như cái đĩa (chim trắng: Fish2); `long` thân thon dài (chép, trắm, mè, trôi, lăng...: Fish1); `small` cá
 * nhỏ thân mảnh (mương: cá nhỏ của Kenney Survival Kit).
 */
export type FishShape = 'deep' | 'disc' | 'long' | 'small'

/** Màu lưng, bụng, vây của một loài (sRGB). */
export type FishTint = { back: string; belly: string; fin: string }

const SPEC: Record<string, { shape: FishShape } & FishTint> = {
  ro_phi_den: { shape: 'deep', back: '#3d4a45', belly: '#8f9a8c', fin: '#4f5a52' },
  dieu_hong: { shape: 'deep', back: '#d8604a', belly: '#f2b49c', fin: '#e07a5a' },
  diec: { shape: 'deep', back: '#7f8a78', belly: '#d4d8cc', fin: '#8f8c70' },
  ro_dong: { shape: 'deep', back: '#5a5a38', belly: '#aaa278', fin: '#6a6040' },
  chim_trang: { shape: 'disc', back: '#8f9aa0', belly: '#e0e4e2', fin: '#c85a3a' },
  chep: { shape: 'long', back: '#8a6a2a', belly: '#dcbc62', fin: '#a8743a' },
  tram_co: { shape: 'long', back: '#4f5c3c', belly: '#cccaa8', fin: '#5c5c48' },
  tram_den: { shape: 'long', back: '#25292b', belly: '#4c5152', fin: '#202325' },
  me_hoa: { shape: 'long', back: '#5c6260', belly: '#c4c8c2', fin: '#4c5250' },
  me_trang: { shape: 'long', back: '#9aa4a8', belly: '#eaeeee', fin: '#b2baba' },
  troi: { shape: 'long', back: '#6a7470', belly: '#ccd0c6', fin: '#b06a5a' },
  chay_mat_do: { shape: 'long', back: '#7a8088', belly: '#dadeda', fin: '#b0584a' },
  nganh: { shape: 'long', back: '#6c6a5e', belly: '#cac6b2', fin: '#7c7a6a' },
  lang: { shape: 'long', back: '#4f5458', belly: '#babebe', fin: '#5a5f62' },
  muong: { shape: 'small', back: '#8a9aa0', belly: '#eef2f0', fin: '#b8c4c8' },
  // loài hiếm trở lên: chưa có model riêng, dùng model theo dáng thân, tô màu theo loài
  ro_phi_bach_tang: { shape: 'deep', back: '#f0d2c8', belly: '#faece6', fin: '#eec0b2' },
  loc: { shape: 'long', back: '#3d4232', belly: '#c6c0a4', fin: '#4c4e3c' },
  tre: { shape: 'long', back: '#4c4238', belly: '#c8bca8', fin: '#564c42' },
  chep_koi: { shape: 'long', back: '#e0622e', belly: '#f4ece0', fin: '#ea8a52' },
  chinh_hoa: { shape: 'long', back: '#5c5a36', belly: '#d6d0a6', fin: '#6c6a42' },
  bong: { shape: 'long', back: '#5f6c4c', belly: '#e0d8bc', fin: '#8a7a54' },
  lang_cham: { shape: 'long', back: '#6c7276', belly: '#d4d6d2', fin: '#7c8286' },
  anh_vu: { shape: 'long', back: '#3f4c48', belly: '#b6beb2', fin: '#505c56' },
  chien: { shape: 'long', back: '#8c6e3c', belly: '#d6c298', fin: '#705632' },
  hoi_van: { shape: 'long', back: '#5f7058', belly: '#ece4dc', fin: '#c07a78' },
  chep_kinh: { shape: 'long', back: '#73663a', belly: '#dccb8a', fin: '#9c7438' },
  hong_vy: { shape: 'long', back: '#303437', belly: '#f0ece4', fin: '#dc4e2c' },
  tra: { shape: 'long', back: '#4f5b63', belly: '#e6eaec', fin: '#7c888e' },
  me_vinh: { shape: 'deep', back: '#8e8c5e', belly: '#eee8d0', fin: '#c4a24a' },
  tai_tuong: { shape: 'deep', back: '#6c6858', belly: '#d6d0ba', fin: '#7e7866' },
  tam: { shape: 'long', back: '#4e565a', belly: '#e0e2dc', fin: '#5e666a' },
  // Sông Amazon (2026-12-04)
  hoang_de: { shape: 'long', back: '#4f6a2e', belly: '#e8c34a', fin: '#d0502a' },
  ngan_long: { shape: 'long', back: '#b8c0c4', belly: '#f2f4f2', fin: '#9aa6aa' },
  tambaqui: { shape: 'deep', back: '#3a3f3a', belly: '#c8b07a', fin: '#2c302c' },
  piranha: { shape: 'deep', back: '#7a8288', belly: '#d8463a', fin: '#5a5e60' },
  ma_ca_rong: { shape: 'long', back: '#a8b0a8', belly: '#eef0ec', fin: '#c8a050' },
  duoi_motoro: { shape: 'disc', back: '#5a4630', belly: '#efe6d6', fin: '#e08a3a' },
  hai_tuong: { shape: 'long', back: '#45503e', belly: '#b04a3a', fin: '#7a3a30' },
  piraiba: { shape: 'long', back: '#5f6466', belly: '#e6e4de', fin: '#6c7072' },
  // thêm 2026-12-05
  jau: { shape: 'long', back: '#6a5a3e', belly: '#d6caac', fin: '#5c4e36' },
  dourada: { shape: 'long', back: '#a89660', belly: '#eee4c6', fin: '#8a7a4c' },
  surubim: { shape: 'long', back: '#585c54', belly: '#eeece4', fin: '#686a60' },
  ro_song_nile: { shape: 'long', back: '#7a8a82', belly: '#e6eae2', fin: '#8c988e' },
}

/** Hệ số béo theo dáng (W = K·L³/100, gam và cm): cá thân cao nặng hơn cá thon cùng chiều dài. */
const CONDITION: Record<FishShape, number> = { deep: 2.6, disc: 3.0, long: 1.5, small: 0.9 }
/** Phóng to một chút cho dễ thấy từ chỗ ngồi (cá treo cách mắt ~3 m). */
const SHOW_SCALE = 1.2

/** Loài không có trong bảng (thêm vào content sau này): đoán dáng theo cân nặng điển hình, màu bạc xám. */
function guess(s: Species): { shape: FishShape } & FishTint {
  const shape: FishShape = s.typicalG < 120 ? 'small' : s.layer === 'mid' ? 'long' : 'deep'
  return { shape, back: '#6f7a78', belly: '#d6dad6', fin: '#7f8684' }
}

const BY_ID = new Map(SPECIES.map((s) => [s.id, s]))

/** Dáng, màu và chiều dài (m, từ mõm tới đuôi) của con cá vừa vớt. */
export function fishLook(speciesId: string, weightG: number): { shape: FishShape; tint: FishTint; lengthM: number } {
  const sp = BY_ID.get(speciesId)
  const spec = SPEC[speciesId] ?? (sp ? guess(sp) : { shape: 'long' as const, back: '#6f7a78', belly: '#d6dad6', fin: '#7f8684' })
  const cm = Math.cbrt((100 * Math.max(1, weightG)) / CONDITION[spec.shape])
  return { shape: spec.shape, tint: { back: spec.back, belly: spec.belly, fin: spec.fin }, lengthM: (cm / 100) * SHOW_SCALE }
}

/** File model của từng dáng thân. */
export const FISH_MODEL_OF: Record<FishShape, string> = { long: FISH_MODELS.long, disc: FISH_MODELS.disc, deep: FISH_MODELS.deep, small: PROP_MODELS.fish_small }
/** Xoay model quanh trục đứng cho đầu hướng +z (cá Quaternius sẵn rồi; cá nhỏ Kenney đầu ở -x). */
export const FISH_TURN: Record<FishShape, number> = { long: 0, disc: 0, deep: 0, small: Math.PI / 2 }

/** Vật liệu của từng model → phần thân nào (lưng, bụng, vây; `dark`: viền sẫm hơn lưng). */
export const FISH_PARTS: Record<FishShape, Record<string, keyof FishTint | 'dark'>> = {
  long: { Top: 'back', Bottom: 'belly', Fins: 'fin' },
  disc: { Body: 'back', Front: 'belly', Fins: 'fin' },
  deep: { Body: 'back', Stripes: 'belly', Outline: 'dark' },
  small: { c_ff7e44: 'back', c_ffb449: 'fin', c_e0e0eb: 'belly' },
}

// ---------------------------------------------------------------- nhấc cá lên

/** Cá treo cách ngọn cần chừng này (m dây). */
export const HANG_M = 0.5
/** Thời gian nhấc cá từ mặt nước lên tới chỗ treo (ms), như mặt cắt 2D (liftPose). */
export const LIFT_MS = 900

const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

type V3 = readonly [number, number, number]

/**
 * Chỗ miệng cá lúc `sinceMs` sau khi vớt: từ chỗ cá ở cuối trận (`from`, trên mặt nước) cong lên tới dưới ngọn cần
 * (`tip`); treo rồi thì đung đưa nhẹ như con lắc. flop (0..1): độ quẫy (mạnh lúc vừa nhấc, sau đó từng đợt).
 */
export function liftedFish(from: V3, tip: V3, sinceMs: number): { mouth: [number, number, number]; u: number; swing: number; flop: number } {
  const u = ease(sinceMs / LIFT_MS)
  const hang: V3 = [tip[0], tip[1] - HANG_M, tip[2]]
  const swing = Math.sin(sinceMs / 420) * (1 - 0.6 * u) * 0.5
  const mouth: [number, number, number] = [
    from[0] + (hang[0] - from[0]) * u + Math.sin(swing) * HANG_M * u,
    from[1] + (hang[1] - from[1]) * u + Math.sin(Math.PI * u) * 0.35,
    from[2] + (hang[2] - from[2]) * u,
  ]
  // quẫy mạnh lúc nhấc, rồi cứ ~1,6 s quẫy một đợt
  const burst = Math.max(0, Math.sin((sinceMs / 1600) * Math.PI * 2)) ** 3
  const flop = Math.max(1 - u * 0.7, 0.25 + 0.75 * burst)
  return { mouth, u, swing, flop }
}
