/**
 * Mắc phải cá sấu (hồ có `caiman` trong content/locations.json, Sông Amazon; chủ dự án chốt 2026-12-04). Hàm thuần,
 * tất định theo seed.
 *
 * Mỗi lần giật dính, có `chance` con trên lưỡi hoá ra là cá sấu: không phải loài cá (không bán, không vào sổ tay, không
 * vào rọng). Trận kéo có trạng thái riêng (FightState.hookedCaiman):
 *   - dây luôn căng cứng; ghì thì quá tải (độ căng > 1) mà gần như không thu được dây;
 *   - ghì cộng dồn `holdSec` giây là quá tải nặng: gãy cần hoặc đứt dây (phần yếu hơn hỏng, như brokenPart);
 *   - thả tay thì nó lôi dây đi, `dragSec` giây là hết dây, dây đứt;
 *   - lối thoát duy nhất: "Cắt dây" (sự kiện `cut` của game.ts), mất thẻo, lưỡi, mồi, cần mòn thêm `cutWear`.
 * Gieo từ một dòng số riêng (không đụng chuỗi số của trận kéo), chỉ khi hồ có `caiman`, nên các hồ khác giữ nguyên.
 */
import type { Location } from '../content'
import { createRng } from './rng'

export interface CaimanState {
  /** ghì quá ngần này (ms, cộng dồn) thì quá tải nặng */
  holdMs: number
  /** thả tay ngần này (ms, cộng dồn) thì hết dây */
  dragMs: number
  heldMs: number
  draggedMs: number
  /** cần mòn thêm khi cắt dây (độ bền) */
  cutWear: number
  /** hết dây: dây đứt (không phải cần gãy) */
  runOut?: true
}

/** Lần giật dính này có phải cá sấu không. `seed`: seed của trận kéo (game.ts). */
export function rollCaiman(loc: Pick<Location, 'caiman'>, seed: number): boolean {
  const c = loc.caiman
  if (!c || c.chance <= 0) return false
  return createRng(seed ^ 0x6ca1_3a11)() < c.chance
}

export function newCaiman(c: NonNullable<Location['caiman']>): CaimanState {
  return { holdMs: c.holdSec * 1000, dragMs: c.dragSec * 1000, heldMs: 0, draggedMs: 0, cutWear: c.cutWear }
}

/** Độ căng cá sấu giữ trên dây: ghì thì vượt sức bộ đồ, thả tay vẫn căng cứng. */
export const CAIMAN_TENSION_REEL = 1.15
export const CAIMAN_TENSION_SLACK = 0.96
/** Cá sấu lôi dây đi khi thả tay (m/s); ghì thì gần như đứng yên (thu được rất ít dây). */
export const CAIMAN_DRAG_MPS = 0.6
export const CAIMAN_REEL_MPS = 0.04

/** Một bước của trạng thái cá sấu: thời gian ghì, thời gian bị lôi, độ căng và quãng dây. `dtMs` = một bước trận kéo. */
export function caimanTick(
  c: CaimanState,
  o: { reeling: boolean; tension: number; distanceM: number; dtMs: number; maxDistanceM: number },
): { caiman: CaimanState; tension: number; distanceM: number; overloaded: boolean } {
  const dt = o.dtMs / 1000
  const target = o.reeling ? CAIMAN_TENSION_REEL : CAIMAN_TENSION_SLACK
  const tension = o.tension + (target - o.tension) * Math.min(1, dt * 8)
  const distanceM = Math.min(o.maxDistanceM, Math.max(0.5, o.distanceM + (o.reeling ? -CAIMAN_REEL_MPS : CAIMAN_DRAG_MPS) * dt))
  const heldMs = c.heldMs + (o.reeling ? o.dtMs : 0)
  const draggedMs = c.draggedMs + (o.reeling ? 0 : o.dtMs)
  const runOut = draggedMs >= c.dragMs
  const next: CaimanState = { ...c, heldMs, draggedMs, ...(runOut ? { runOut: true as const } : {}) }
  return { caiman: next, tension, distanceM, overloaded: heldMs >= c.holdMs || runOut }
}
