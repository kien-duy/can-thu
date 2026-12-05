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
import type { Twitch } from './bite'
import type { Strip } from './piranha'
import { between, createRng, type Rng } from './rng'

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

/** Phao bị cá sấu lôi chìm bao lâu (ms giờ game, thu theo chế độ nhanh nhưng không dưới 1/4) trước khi mồi mất. */
export const BAIT_TAKE_MS: readonly [number, number] = [900, 1600]

/**
 * Cá sấu đớp mồi cá sống (hồ có `caiman.baitTake`, chỉ gọi khi lưỡi móc mồi có `fish`). Có `chance` một con tới sau
 * `atSec` giây kể từ lúc mồi chìm; cá thật tới trước, hoặc mồi đã hết, thì không có gì. Phao bị lôi chìm mạnh một cái
 * rồi nổi lên: mồi mất (Strip `cleaned`, `by: 'caiman'`), không giật dính được gì. Không có thì undefined.
 */
export function planBaitTake(
  rng: Rng,
  loc: Pick<Location, 'caiman'>,
  o: { settledAt: number; scale: number; fishAt: number; dissolveAt: number; amp: number },
): { strip: Strip; twitches: Twitch[] } | undefined {
  const b = loc.caiman?.baitTake
  if (!b || rng() >= b.chance) return undefined
  const start = o.settledAt + between(rng, b.atSec[0], b.atSec[1]) * 1000 * o.scale
  if (start >= o.fishAt || start >= o.dissolveAt) return undefined
  const durMs = between(rng, BAIT_TAKE_MS[0], BAIT_TAKE_MS[1]) * Math.max(o.scale, 0.25)
  const end = start + durMs
  return {
    strip: { by: 'caiman', speciesId: 'caiman', start, end, cleaned: true, hookable: false, weightG: 0 },
    twitches: [{ at: start, durMs, amp: 3 * o.amp }],
  }
}
