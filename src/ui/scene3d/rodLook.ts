/**
 * Hình cây cần người chơi đang cầm trong cảnh 3D (Scene3D.tsx RodAndLine dựng hình, people3d.tsx đặt tay lên cần).
 * Hàm thuần, không đụng three.
 *
 * - Cần mua (tre, carbon, cần cứng): cần tay 3 khúc 3,6 m, gốc tì đất trước ghế, chĩa ra hồ (ROD trong layout.ts).
 * - Cành tre miễn phí (GEAR.starter.freeRod): cành ngắn hơn hẳn, tự nhiên cong xuống, không có cán, vài chiếc lá; người
 *   câu cầm một tay, nên gốc cành nằm trong nắm tay phải chứ không tì đất.
 *
 * Cả hai đều 3 khúc nối nhau (cùng chỗ nối, cùng chỗ gãy), nên dây, ngọn cần (ROD_TIP), cần nhấc theo độ căng, dòng
 * cần, gãy cần chạy y như nhau.
 */
import { isFreeRod } from '../../game/player'
import { ROD } from './layout'

type V3 = readonly [number, number, number]

export interface RodLook {
  twig: boolean
  /** gốc cần (hệ nhìn) */
  butt: V3
  /** nghiêng về phía hồ (rad, quanh trục x) */
  pitch: number
  /** chếch sang phải (rad, quanh trục z, âm là sang phải), trước khi dòng cần */
  roll: number
  /** dài mỗi khúc (m), 3 khúc */
  piece: number
  /** bán kính gốc → ngọn (4 số: đầu dưới mỗi khúc và ngọn) */
  radii: readonly [number, number, number, number]
  /** độ cong sẵn ở chỗ nối khúc 2, khúc 3 (rad, âm là cong xuống về phía hồ) */
  bow: readonly [number, number]
  /** tay phải nắm cần ở quãng này tính từ gốc (m) */
  grip: readonly [number, number]
}

export const POLE_LOOK: RodLook = { twig: false, butt: ROD.butt, pitch: ROD.pitch, roll: 0, piece: 1.2, radii: [0.022, 0.016, 0.011, 0.006], bow: [0, 0], grip: [0.3, 1.6] }

/**
 * Cành tre: dài 3 × 0,55 m, gốc trong nắm tay phải người câu ngồi ghế (cao ngang gối), cong dần xuống về phía hồ.
 * Ngẩng hơn cần dài và chếch sang phải để ngọn còn nằm trong khung hình góc ngồi câu (camera ở sau vai phải), cả
 * điện thoại cầm dọc (khung ngang rất hẹp).
 */
export const TWIG_LOOK: RodLook = { twig: true, butt: [0.24, 0.58, 1.42], pitch: -0.78, roll: -0.38, piece: 0.55, radii: [0.013, 0.01, 0.0075, 0.004], bow: [-0.16, -0.24], grip: [0.02, 0.18] }

export const rodLook = (rodId: string): RodLook => (isFreeRod(rodId) ? TWIG_LOOK : POLE_LOOK)

/**
 * Cần đang vẽ: từ lúc quăng tới hết lượt là cần đã quăng (game.cast.rodId), vì gãy cần thì túi đã lắp sẵn cần khác
 * mà cảnh vẫn phải vẽ cây vừa gãy; chưa quăng thì cần đang lắp.
 */
export function shownRodId(phase: string, castRodId: string | undefined, equippedRod: string): string {
  return phase !== 'ready' && phase !== 'charging' && castRodId ? castRodId : equippedRod
}

/** Chiếc lá trên cành tre: khúc (1, 2: khúc giữa, khúc ngọn), cách chỗ nối của khúc đó (0..1), xoay quanh cành, chĩa ra. */
export const TWIG_LEAVES: readonly { piece: 1 | 2; at: number; around: number; tilt: number; len: number }[] = [
  { piece: 1, at: 0.35, around: 0.6, tilt: 0.9, len: 0.15 },
  { piece: 1, at: 0.8, around: -2.2, tilt: 0.8, len: 0.13 },
  { piece: 2, at: 0.3, around: 2.4, tilt: 0.95, len: 0.14 },
  { piece: 2, at: 0.62, around: -0.4, tilt: 0.75, len: 0.12 },
  { piece: 2, at: 0.9, around: 1.6, tilt: 0.6, len: 0.1 },
]
