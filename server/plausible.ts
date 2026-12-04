// Kiểm tra "có hợp lý không" cho con cá gửi lên: rẻ, không chặn người chơi thật.
// Con cá đáng ngờ vẫn được lưu (sổ tay vẫn chạy) nhưng bị gắn cờ `suspect` và không lên bảng xếp hạng.
//
// Thời gian kéo cá tối thiểu suy ra thẳng từ luật trong src/sim/fight.ts (không đo, không đoán):
//   * cá chỉ vớt được khi sức cá (stamina) từ 1 tụt xuống LANDABLE_STAMINA (0,25);
//   * mỗi giây sức cá tụt (0,008 + 0,055 × độ căng) / staminaScale, nhân STEER_GOOD_STAMINA khi dòng đúng bài;
//   * độ căng không vượt quá lực kéo lớn nhất của con cá (lúc vật) + 0,45 (ghì) chia sức bộ đồ (≥ 1),
//     cộng STEER_BAD_TENSION (tính cả vào cho chắc, dù dòng sai thì không được nhân 1,6).
// Ghép các mức tệ nhất (nhanh nhất) lại cho ra một sàn mà sim không thể xuống dưới, dù kéo bằng máy.
// Máy lag hay tab ẩn chỉ làm trận kéo dài thêm (game.ts bỏ bớt thời gian chứ không bù), nên thời gian thật
// giữa hai con cá luôn ≥ thời gian trong sim. Sàn còn được nhân FIGHT_LENIENCY (0,5) cho thoáng.
import type { Species } from '../src/content'
import { LANDABLE_DISTANCE_M, LANDABLE_STAMINA, STEER_BAD_TENSION, STEER_GOOD_STAMINA } from '../src/sim/fight'
import { GAME_HOUR_MS } from '../src/sim/speed'

/** Chỉ đòi một nửa sàn lý thuyết: lệch đồng hồ, làm tròn, sửa sim về sau cũng không gắn cờ nhầm người thật. */
export const FIGHT_LENIENCY = 0.5
/** Sức chịu nhỏ nhất của bộ đồ (cần tre + dây 1.0, xem content/gear.json). */
const MIN_GEAR_STRENGTH = 1
/** Tốc độ thu dây lớn nhất trong sim (m/s, khi lực cá bằng 0). */
const MAX_REEL_MS = 1.6

/** Sàn lý thuyết (ms) của một trận kéo trong sim, chưa nhân độ thoáng. */
export function fightFloorMs(sp: Species, weightG: number, castMinM = 0): number {
  const size = Math.min(2.2, Math.max(0.4, weightG / sp.typicalG))
  const power = Math.min(0.85, sp.fight.power * (0.55 + 0.45 * size))
  const staminaScale = sp.fight.stamina * (0.5 + 0.5 * size)
  const maxPull = power * (1 + sp.fight.surge * 1.5)
  const maxTension = (maxPull + 0.45) / MIN_GEAR_STRENGTH + STEER_BAD_TENSION
  const drainPerSec = ((0.008 + 0.055 * maxTension) / staminaScale) * STEER_GOOD_STAMINA
  const staminaMs = ((1 - LANDABLE_STAMINA) / drainPerSec) * 1000
  const reelMs = (Math.max(0, castMinM - LANDABLE_DISTANCE_M) / MAX_REEL_MS) * 1000
  return Math.max(staminaMs, reelMs)
}

/** Khoảng tối thiểu (ms) phải có trước khi con cá này lên bờ: từ con cá trước, hoặc từ lúc mở ca. */
export function minFightMs(sp: Species, weightG: number, castMinM = 0): number {
  return Math.floor(fightFloorMs(sp, weightG, castMinM) * FIGHT_LENIENCY)
}

/**
 * Tổng cân nặng một ca: tối đa SHIFT_KG_FLOOR kg + SHIFT_KG_PER_HOUR kg cho mỗi giờ game đã câu.
 * Người chơi chăm ở Hồ Vực Rồng (cá 15–45 kg, cân bằng lại 2026-12-04: cá ăn dày hơn) trung bình ~450 kg/giờ game, ca
 * may nhất trong 200 ca đo ~520 kg/giờ game (replica/economy.md), nên 600 kg mỗi giờ game (trước 2026-12-04: 300, ca
 * chăm ở Vực Rồng vượt trần). Sàn 300 kg cho phép ca ngắn may mắn ở
 * Sông Amazon (cá tới 150 kg, 2026-12-04) dính liền hai con gần tối đa (trước đó 90 kg cho Hồ Vực Rồng, cá 15–40 kg;
 * trước nữa 40 kg, cho hai con trắm đen 20 kg).
 * Game nhanh gấp GAME_SPEED (src/sim/speed.ts): cá tới rỉa nhanh gấp đôi, nên một giờ thật được tới
 * SHIFT_KG_PER_HOUR × GAME_SPEED kg (trận kéo vẫn theo giờ thật, nên thực tế ít hơn; trần tính rộng cho chắc).
 * Thời gian kéo cá tối thiểu (minFightMs) không đổi theo GAME_SPEED: trận kéo không nhanh lên.
 */
export const SHIFT_KG_FLOOR = 300
export const SHIFT_KG_PER_HOUR = 600

export function shiftWeightCapG(elapsedMs: number): number {
  return Math.round((SHIFT_KG_FLOOR + (SHIFT_KG_PER_HOUR * Math.max(0, elapsedMs)) / GAME_HOUR_MS) * 1000)
}

export type SuspectReason = 'too_fast' | 'shift_weight' | 'unknown_seat'
