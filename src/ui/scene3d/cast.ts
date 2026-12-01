/**
 * Quăng câu và cá đang kéo trong cảnh 3D: hàm thuần (không đụng three), Scene3D.tsx dựng hình.
 *
 * - Góc ngồi câu nhìn vào một điểm cố định giữa tầm quăng của địa điểm, không bám theo phao: quăng nhẹ thì phao rơi
 *   gần (thấp, to trên màn hình), quăng mạnh thì rơi xa (cao, nhỏ), người chơi thấy được lực quăng.
 * - Phao bay theo đường vồng từ ngọn cần tới chỗ rơi trong một nhịp ngắn (CAST_FLIGHT_MS), chạm nước thì nổi gợn.
 * - Lúc kéo, chỉ có một bóng cá chung cho mọi loài (cùng cỡ, cùng màu) ở cuối dây, đầu quay theo hướng cá chạy:
 *   không lộ loài, không lộ cân nặng (lời báo kết quả mới nói cá gì).
 */

export type V3 = readonly [number, number, number]

/** Phao nằm ở x này trên mặt nước (cùng đường thẳng ra hồ trước mặt người câu). */
export const FLOAT_X = 0.2
/** Thời gian phao bay từ ngọn cần tới chỗ rơi (ms, thời gian thật, không theo ?fast=1). */
export const CAST_FLIGHT_MS = 650

const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

/**
 * Góc ngồi câu: sau vai phải người câu, đủ cao để nhìn xuống mặt hồ (phao gần nằm thấp, phao xa nằm cao trên màn
 * hình), vẫn gần đầu người câu hơn FIRST_PERSON_M (game/camera.ts) nên không vẽ thân.
 */
export const SEAT_EYE: V3 = [0.9, 1.9, 2.05]
/** Góc ngồi câu thu hẹp góc nhìn chừng này (ống kính dài hơn): tầm quăng chiếm nhiều màn hình hơn, gần/xa rõ hơn. */
export const SEAT_ZOOM = 0.8

/** Điểm góc ngồi câu nhìn vào: trên mặt nước, giữa tầm quăng [gần, xa] của địa điểm (m tính từ bờ). */
export function seatLook(castDistanceM: readonly [number, number]): [number, number, number] {
  return [FLOAT_X, 0.1, -(castDistanceM[0] + castDistanceM[1]) / 2]
}

/**
 * Phao đang bay: `sinceMs` sau khi thả nút quăng, từ ngọn cần `tip` tới chỗ rơi `land`. Đi ngang đều dần (chậm lại
 * lúc sắp rơi), lên một đường vồng cao hơn khi quăng xa. airborne = false là đã chạm nước (pos = land).
 */
export function castFlight(tip: V3, land: V3, sinceMs: number): { pos: [number, number, number]; u: number; airborne: boolean } {
  const u = Math.max(0, Math.min(1, sinceMs / CAST_FLIGHT_MS))
  if (u >= 1) return { pos: [land[0], land[1], land[2]], u: 1, airborne: false }
  // ngang: nhanh lúc rời ngọn rồi chậm dần (như vật bị ném); cao: vồng theo parabol trên đường nối hai đầu
  const k = 1 - (1 - u) * (1 - u)
  const span = Math.hypot(land[0] - tip[0], land[2] - tip[2])
  const arc = 0.4 + span * 0.12
  return {
    pos: [tip[0] + (land[0] - tip[0]) * k, tip[1] + (land[1] - tip[1]) * ease(u) + arc * 4 * u * (1 - u), tip[2] + (land[2] - tip[2]) * k],
    u,
    airborne: true,
  }
}

// ---------------------------------------------------------------- bóng cá lúc kéo

/** Bóng cá dài chừng này (m) cho mọi loài, mọi cỡ: không lộ cân nặng. */
export const FIGHT_FISH_M = 1

/**
 * Hướng đầu cá (góc quanh trục đứng, 0 = về +z tức là về phía bờ, dương về +x). Cá chạy ngang thì quay đầu sang
 * phía đó; đang vùng chạy thì quay ra hồ (-z); bị dắt thì mõm quay về bờ.
 */
export function fightHeading(fishDir: -1 | 0 | 1, surging: boolean): number {
  // thành phần dọc nhỏ: cá chạy ngang thì thân nằm gần như ngang màn hình (nhìn từ bờ thấy rõ cả thân)
  const z = surging ? -0.35 : 0.3
  return Math.atan2(fishDir, z)
}

/**
 * Bóng cá và các vệt bọt sau đuôi: miệng cá ở cuối dây (`mouth`), thân kéo về phía sau đầu; bọt rải sau đuôi, càng
 * xa càng nhạt. Đang vùng chạy thì vệt dài và đậm hơn. t: giây (cho bọt nhấp nhô).
 */
export function fightFish(mouth: V3, heading: number, surging: boolean, t: number) {
  const hx = Math.sin(heading)
  const hz = Math.cos(heading)
  const body: [number, number, number] = [mouth[0] - hx * FIGHT_FISH_M * 0.5, 0, mouth[2] - hz * FIGHT_FISH_M * 0.5]
  const n = surging ? 5 : 3
  const foam = Array.from({ length: n }, (_, i) => {
    const back = FIGHT_FISH_M * 0.9 + i * (surging ? 0.32 : 0.24)
    // vệt chữ V mở dần sau đuôi, hai bên so le
    const side = (i % 2 ? 1 : -1) * (0.06 + i * 0.05)
    const bob = 0.5 + 0.5 * Math.sin(t * 6 + i * 1.7)
    return {
      pos: [mouth[0] - hx * back + hz * side, 0, mouth[2] - hz * back - hx * side] as [number, number, number],
      scale: (surging ? 0.22 : 0.16) * (1 - i / (n + 1)) * (0.8 + 0.4 * bob),
      opacity: (surging ? 0.75 : 0.5) * (1 - i / (n + 0.5)),
    }
  })
  // thân uốn: đuôi quẫy nhanh khi vùng chạy
  const wiggle = Math.sin(t * (surging ? 16 : 7)) * (surging ? 0.28 : 0.12)
  return { body, heading, wiggle, foam }
}
