/**
 * Cá to xé cá đang mắc (hồ có `predation` trong content/locations.json, Sông Amazon). Hàm thuần, tất định theo seed.
 *
 * Đang kéo một con nhẹ hơn `maxPreyG`, có `chance` một con săn mồi to của hồ (`predators`, theo trọng số loài ở hồ) lao
 * tới đớp vào giây `atSec` của trận kéo (trận xong trước đó thì thôi):
 *   - 'robbed': cá trên lưỡi mất. `cut` = thẻo bị răng cắt đứt (mất thẻo, lưỡi), không thì chỉ còn cái đầu trên lưỡi.
 *   - 'swallowed' (`swallowShare` số lần): con to nuốt luôn cả con cá lẫn lưỡi; trận kéo chuyển sang con to, nó vọt
 *     chạy ngay, cần không hợp cỡ con to thì có thể gãy (surgeSnap, sim/rodFit.ts).
 * Rút từ một dòng số riêng (không đụng chuỗi số của trận kéo), chỉ khi hồ có `predation` và con cá đủ nhỏ.
 */
import type { Location, Species } from '../content'
import { sampleWeight } from './bite'
import { between, createRng, weighted } from './rng'
import { rodFit } from './rodFit'
import { lakeWeightMul } from './setup'

/** Sức và độ bền của một con cá cụ thể trong trận kéo (fight.ts initFight dùng chung). */
export function fishParams(s: Pick<Species, 'typicalG' | 'fight'>, weightG: number): { power: number; staminaScale: number; surge: number } {
  const size = Math.min(2.2, Math.max(0.4, weightG / s.typicalG))
  return { power: Math.min(0.85, s.fight.power * (0.55 + 0.45 * size)), staminaScale: s.fight.stamina * (0.5 + 0.5 * size), surge: s.fight.surge }
}

export interface Ambush {
  /** ms tính từ lúc dính cá (FightState.elapsedMs) */
  atMs: number
  kind: 'robbed' | 'swallowed'
  /** con săn mồi */
  speciesId: string
  weightG: number
  /** 'robbed': thẻo bị cắt đứt (mất thẻo, lưỡi) thay vì chỉ còn cái đầu cá trên lưỡi */
  cut: boolean
  /** 'swallowed': thông số trận kéo với con to (tính sẵn để fight.ts không phải đọc nội dung) */
  power: number
  staminaScale: number
  surge: number
  leaderWear: number
  shake: number
  rodStrength: number
  strength: number
  surgeSnap: number
  hookMaxG?: number
}

export interface AmbushInput {
  /** con cá đang mắc */
  preyG: number
  /** seed riêng của lần này (game.ts lấy từ seed của trận kéo) */
  seed: number
  /** sức cần, dây lúc quăng (chưa tính độ hợp cỡ cá) và độ H của cần; không có độ H = coi như vừa mọi cỡ */
  rodStrength: number
  lineStrength: number
  ratingH?: number
  hookMaxG?: number
  leaderWearMul?: number
  flood?: boolean
}

export function planAmbush(loc: Location, species: readonly Species[], o: AmbushInput): Ambush | undefined {
  const p = loc.predation
  if (!p || o.preyG >= p.maxPreyG) return undefined
  const rng = createRng(o.seed ^ 0x2f6b_1a3d)
  if (rng() >= p.chance) return undefined
  const pool = p.predators.flatMap((id) => {
    const sp = species.find((s) => s.id === id)
    const entry = loc.species.find((x) => x.id === id)
    return sp && entry ? [{ item: { sp, entry }, weight: entry.weight * lakeWeightMul(sp, loc, o.flood) }] : []
  })
  if (pool.length === 0) return undefined
  const { sp, entry } = weighted(rng, pool)
  const atMs = between(rng, p.atSec[0], p.atSec[1]) * 1000
  // con săn mồi luôn to hơn hẳn con mồi
  const weightG = Math.max(sampleWeight(rng, sp, entry), Math.round(o.preyG * 3))
  const swallowed = rng() < p.swallowShare
  const cut = rng() < 0.5
  const fit = o.ratingH ? rodFit(o.ratingH, weightG) : undefined
  const rodStrength = o.rodStrength * (fit?.strengthMul ?? 1)
  return {
    atMs,
    kind: swallowed ? 'swallowed' : 'robbed',
    speciesId: sp.id,
    weightG,
    cut,
    ...fishParams(sp, weightG),
    leaderWear: sp.leaderWear * (o.leaderWearMul ?? 1),
    shake: sp.shakeOff,
    rodStrength,
    strength: rodStrength * o.lineStrength,
    surgeSnap: fit?.snapChance ?? 0,
    ...(o.hookMaxG !== undefined ? { hookMaxG: o.hookMaxG } : {}),
  }
}
