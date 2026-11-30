/**
 * Đường đi của sinh vật ghé qua có chân hay bơi (trâu, nai, khỉ, vịt, ếch) theo tiến độ lượt ghé p (0..1).
 * Hàm thuần: Scene3D.tsx đặt sinh vật theo đây, bài kiểm tra cảnh (audit.ts) lấy mẫu đúng đường này để xem trâu
 * có đứng dưới nước, nai có đứng mép nước, khỉ có đứng trên bờ không. Chim, bướm, chuồn chuồn, đom đóm bay
 * trên không nên không có ở đây.
 */
import type { PlaceClass } from './layout'
import { FAR_BANK_Y, WATER_Y } from './terrain'

export type Walker = 'buffalo' | 'deer' | 'monkey' | 'duck' | 'frog'
export const WALKERS: readonly Walker[] = ['buffalo', 'deer', 'monkey', 'duck', 'frog']
export const isWalker = (v: string): v is Walker => (WALKERS as readonly string[]).includes(v)

/** y: chỗ chân chạm (mặt đất, mặt nước, hay đáy nông khi lội); ry: hướng mặt (đầu model hướng +z). */
export type VisitorPose = { x: number; y: number; z: number; ry: number; action: 'Walk' | 'Idle' | 'Eating' }

/**
 * Chỗ được đứng của từng loài (audit.ts): trâu lội dưới nước ngập nửa chân, nai đi trên bờ xa rồi đứng uống nước
 * ở mép bờ, khỉ trên bờ, vịt bơi giữa hồ, ếch nhảy quanh mép nước gần chân người câu (đang nhảy nên không kiểm độ
 * cao). r: bán kính thân (m); reach: cách mép nước tối đa (m); still: luật riêng lúc đứng yên (uống nước, ngó).
 */
export const WALKER_RULES: Record<Walker, { cls: PlaceClass; r: number; reach?: number; airborne?: boolean; still?: { cls: PlaceClass; reach?: number } }> = {
  buffalo: { cls: 'water', r: 0.6 },
  deer: { cls: 'land', r: 0.35, still: { cls: 'edge', reach: 0.8 } },
  monkey: { cls: 'land', r: 0.25 },
  duck: { cls: 'water', r: 0.25 },
  frog: { cls: 'edge', r: 0.08, reach: 2, airborne: true },
}

/** Đi vào (30% đầu lượt), đứng (uống nước 35–75%), đi ra (20% cuối). */
function phases(p: number) {
  const walkIn = Math.min(1, p / 0.3)
  const walkOut = p > 0.8 ? (p - 0.8) / 0.2 : 0
  const action: VisitorPose['action'] = p < 0.3 || p > 0.8 ? 'Walk' : p > 0.35 && p < 0.75 ? 'Eating' : 'Idle'
  return { walkIn, walkOut, action }
}

/** Tư thế ở tiến độ p (0..1); `el`: giây đồng hồ cảnh (ếch nhảy). */
export function visitorPose(kind: Walker, p: number, el = 0): VisitorPose {
  const { walkIn, walkOut, action } = phases(p)
  switch (kind) {
    case 'duck':
      // bơi ngang giữa hồ, trong lòng hồ (hồ núi có bờ đá hai bên từ |x| ≈ 11)
      return { x: -8 + p * 16, y: WATER_Y + 0.05, z: -18, ry: Math.PI / 2, action: 'Walk' }
    case 'frog':
      return { x: -2 + p * 3, y: 0.15 + Math.abs(Math.sin(el * 4)) * 0.3, z: 0.8 - p * 0.5, ry: 0, action: 'Walk' }
    case 'buffalo': {
      // từ ngoài khúc sông lội chéo vào gần bờ xa, đứng ngập nửa chân, rồi lội ra (luôn ở dưới nước)
      const x = 12 - walkIn * 3 + walkOut * 3
      const z = -27 + walkIn * 2 - walkOut * 2
      return { x, y: -0.35, z, ry: p > 0.8 ? Math.atan2(3, -2) : Math.atan2(-3, 2), action }
    }
    case 'deer': {
      // từ bìa rừng bờ xa đi ra mép bờ, cúi uống nước, rồi quay vào rừng (luôn trên bờ, mặt đất bờ xa)
      const x = 11 - walkIn * 2 + walkOut * 2
      const z = -30.6 + walkIn * 2.2 - walkOut * 2.2
      return { x, y: FAR_BANK_Y, z, ry: p > 0.8 ? Math.atan2(2, -2.2) : Math.atan2(-2, 2.2), action }
    }
    case 'monkey': {
      // khỉ (hình khối) chạy ra mép bờ xa ngó rồi chạy vào
      const z = -30.5 + walkIn * 1.7 - walkOut * 1.7
      return { x: -10, y: FAR_BANK_Y, z, ry: 0, action }
    }
  }
}
