/**
 * Cá hiếm và cá huyền thoại. Hàm thuần, tất định.
 *
 * Độ hiếm nằm ở trọng số loài của hồ (content/locations.json): loài hiếm chiếm chừng 1 % số lượt cá cắn, rất hiếm
 * chừng 0,1 %, huyền thoại ≤ 0,01 % (đo trung bình 24 giờ, chỗ mặc định, đồ trung tính: `tierShares`).
 * Huyền thoại "săn" được: đủ mọi điều kiện trong `hunt` (giờ, chỗ ngồi, tầng mồi, mồi hợp, thời tiết) thì trọng số
 * nhân `boost`, đủ để người kiên trì gặp (chừng 0,2–0,5 % số lượt); thiếu một điều kiện là gần như không bao giờ.
 *
 * Hạng cỡ khủng (trắm đen khủng) không phải loài riêng: khi loài có `trophy` cắn, cân nặng thường bị chặn dưới
 * `trophy.minG`; rút trúng `chance` (đủ điều kiện thì `huntChance`) mới ra con từ `minG` tới cân tối đa.
 */
import type { Hunt, Location, Rarity, Species } from '../content'
import type { Rng } from './rng'
import { baitMatch, baitOffsetCm, type Setup } from './setup'

/** Mọi điều kiện săn có ghi đều đúng. Không có setup (không biết chỗ ngồi, mồi) thì chỉ đủ khi hunt chỉ đòi giờ. */
export function huntMet(h: Hunt, hour: number, loc: Location, s: Species, setup: Setup | undefined): boolean {
  if (h.hours && !h.hours.includes(hour)) return false
  if (!setup) return !h.seats && !h.layer && h.minBaitMatch === undefined && !h.weather
  if (h.seats && !(setup.seatId && h.seats.includes(setup.seatId))) return false
  if (h.weather && !(setup.weather && h.weather.includes(setup.weather))) return false
  if (h.layer) {
    const hanging = baitOffsetCm(loc, setup) < -6
    if (hanging !== (h.layer === 'mid')) return false
  }
  if (h.minBaitMatch !== undefined && !(setup.bait && baitMatch(s, setup.bait, setup.waterTempC) >= h.minBaitMatch)) return false
  return true
}

/** Hệ số nhân trọng số loài vì điều kiện săn: 1 với loài thường hoặc khi chưa đủ điều kiện. */
export function huntFactor(s: Species, hour: number, loc: Location, setup: Setup | undefined): number {
  return s.hunt && huntMet(s.hunt, hour, loc, s, setup) ? s.hunt.boost : 1
}

/** Cân tối đa của cỡ thường (dưới hạng khủng). */
export function normalMaxG(s: Species): number {
  return s.trophy ? s.trophy.minG - 1 : s.weightG[1]
}

/** Có ra con khủng không, và nếu có thì nặng bao nhiêu. Chỉ rút số khi loài có `trophy`. */
export function rollTrophy(rng: Rng, s: Species, hour: number, loc: Location, setup: Setup | undefined, lakeMaxG?: number): number | undefined {
  const t = s.trophy
  // hồ chặn cỡ dưới mốc khủng (khoảng cân riêng của hồ): không có con khủng, không rút số
  if (!t || (lakeMaxG !== undefined && lakeMaxG < t.minG)) return undefined
  const top = Math.min(s.weightG[1], lakeMaxG ?? Infinity)
  const chance = huntMet(t.hunt, hour, loc, s, setup) ? t.huntChance : t.chance
  const u = rng()
  if (u >= chance) return undefined
  // trong hạng khủng vẫn lệch về phía nhẹ: con càng to càng hiếm
  const x = (u / Math.max(1e-9, chance)) ** 2
  return Math.round(t.minG + x * (top - t.minG))
}

/** Con cá cụ thể này có phải cỡ khủng không. */
export const isTrophy = (s: Species, weightG: number): boolean => !!s.trophy && weightG >= s.trophy.minG

/** Độ hiếm của một con cá cụ thể: trắm đen từ 20 kg là huyền thoại dù loài vẫn thường. */
export function catchRarity(s: Species, weightG: number): Rarity {
  return isTrophy(s, weightG) ? 'legendary' : s.rarity
}

/**
 * Tỉ lệ số lượt cắn theo độ hiếm ở một hồ "trung tính": trọng số của hồ × giờ ăn, trung bình đều 24 giờ, chưa tính
 * đồ nghề, mồi, điều kiện săn. Để test và ghi chú kinh tế; sim thật vẫn đi qua planSpeciesBite.
 */
export function tierShares(loc: Location, species: readonly Species[], hourFactor: (s: Species, h: number) => number): Record<Rarity, number> {
  const byId = new Map(species.map((s) => [s.id, s]))
  const out: Record<Rarity, number> = { common: 0, rare: 0, very_rare: 0, legendary: 0 }
  for (let h = 0; h < 24; h++) {
    const ws = loc.species.map((ls) => {
      const s = byId.get(ls.id)!
      return { r: s.rarity, w: ls.weight * hourFactor(s, h) }
    })
    const total = ws.reduce((a, x) => a + x.w, 0)
    for (const x of ws) out[x.r] += x.w / total / 24
  }
  return out
}
