/**
 * Đàn piranha rỉa mồi (hồ có `piranha` trong content/locations.json, Sông Amazon). Hàm thuần, tất định theo rng.
 *
 *   mồi chìm ── arriveSec ──▶ start ── đàn rỉa lắt nhắt (stripSec) ──▶ end
 *                                    └─ cá thật tới giữa đợt (nibbleStart < end): đàn tản ra, end = nibbleStart
 *   hết đợt mà cá thật chưa tới: mồi trên lưỡi mất (`cleaned`), lượt câu thành lưỡi trống, kết quả "Piranha rỉa sạch mồi"
 *
 * Giật giữa đợt: `hookable` thì dính một con piranha (`weightG`), không thì hụt (cả đàn chạy). Lần quăng mà cá thật tới
 * trước đàn thì không có đàn nào. Mỗi lần quăng đã tốn một lần móc mồi (player.useBait lúc quăng): bị rỉa sạch là mất
 * trắng lần móc đó, phải móc mồi mới quăng lại.
 */
import type { Location, Species } from '../content'
import { sampleWeight, type Twitch } from './bite'
import { between, type Rng } from './rng'

export interface Strip {
  /** 'caiman': không phải đàn piranha mà cá sấu đớp mất mồi cá sống (sim/caiman.ts planBaitTake); speciesId khi đó là 'caiman' */
  by?: 'caiman'
  speciesId: string
  /** đàn tới (ms) */
  start: number
  /** đàn tản ra hoặc rỉa sạch mồi (ms) */
  end: number
  /** true = hết đợt mà cá thật chưa tới: mồi trên lưỡi mất lúc `end` */
  cleaned: boolean
  /** giật giữa đợt thì dính một con */
  hookable: boolean
  /** cân của con piranha dính lưỡi nếu giật trúng */
  weightG: number
}

export interface StripInput {
  settledAt: number
  /** như PlanOptions.timeScale */
  scale: number
  /** đang móc mồi sống (đàn đánh hơi mạnh hơn) */
  live: boolean
  /** lưỡi có mồi không (không mồi thì không có gì để rỉa) */
  hasBait: boolean
  /** cá thật bắt đầu rỉa lúc này; lượt không có cá (mồi rã trước) thì Infinity */
  fishAt: number
  /** mồi rã hết lúc này */
  dissolveAt: number
  /** độ to của phao (signalScale × độ cứng cần) cho nhịp phao lúc đàn rỉa */
  amp: number
}

/** Cơ hội có đàn tới ở một lần quăng: `chance`, mồi sống nhân `liveMul`, trần MAX_STRIP_CHANCE. */
export const MAX_STRIP_CHANCE = 0.95
export function stripChance(p: NonNullable<Location['piranha']>, live: boolean): number {
  return Math.min(MAX_STRIP_CHANCE, p.chance * (live ? p.liveMul : 1))
}

/**
 * Kế hoạch đàn piranha của một lần quăng; không có đàn thì undefined. `twitches`: nhịp phao lúc đàn rỉa (giật lắt nhắt,
 * nhanh, cả lên lẫn xuống), cộng vào twitches của lượt.
 */
export function planStrip(rng: Rng, loc: Location, piranha: Species, o: StripInput): { strip: Strip; twitches: Twitch[] } | undefined {
  const p = loc.piranha
  if (!p || !o.hasBait) return undefined
  if (rng() >= stripChance(p, o.live)) return undefined
  const start = o.settledAt + between(rng, p.arriveSec[0], p.arriveSec[1]) * 1000 * o.scale
  // cá thật tới trước đàn, hoặc mồi đã rã: không có đàn
  if (start >= o.fishAt || start >= o.dissolveAt) return undefined
  // đợt rỉa không thu nhỏ quá mức ở chế độ nhanh, để còn kịp thấy phao giật
  const full = start + between(rng, p.stripSec[0], p.stripSec[1]) * 1000 * Math.max(o.scale, 0.25)
  const end = Math.min(full, o.fishAt, o.dissolveAt)
  const cleaned = end < o.fishAt
  const hookable = rng() < p.hookChance
  const entry = loc.species.find((x) => x.id === piranha.id)
  const weightG = sampleWeight(rng, piranha, entry)
  const twitches: Twitch[] = []
  const step = Math.max(o.scale, 0.25)
  for (let t = start + between(rng, 100, 300); t < end - 150; t += between(rng, 250, 700) * step) {
    const durMs = between(rng, 150, 300)
    const sign = rng() < 0.4 ? -1 : 1
    twitches.push({ at: t, durMs, amp: sign * piranha.bite.decoy.amp * o.amp * between(rng, 0.6, 1.3) })
  }
  return { strip: { speciesId: piranha.id, start, end, cleaned, hookable, weightG }, twitches }
}

/** Đàn piranha đang rỉa lúc t không. */
export const stripping = (s: Strip | undefined, t: number): boolean => !!s && t >= s.start && t < s.end

/** Mồi đã bị rỉa sạch lúc t chưa. */
export const strippedBy = (s: Strip | undefined, t: number): boolean => !!s && s.cleaned && t >= s.end
