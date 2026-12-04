import { describe, expect, it } from 'vitest'
import { GEAR, LOCATIONS, locationOf, SPECIES, speciesOf } from '../content'
import { newPlayer, setupFor } from '../game/player'
import { planSpeciesBite } from './bite'
import { advanceFight, initFight, outcomeOf } from './fight'
import { type GameConfig, initialState, reduce } from './game'
import { createRng } from './rng'
import { ROD_FITS, rodFit, rodMaxG, rodMinG, rodSuits } from './rodFit'
import type { Setup } from './setup'

/** Người kéo khéo (như economy.ts): dòng cần ngược hướng cá, ghì khi dây căng dưới 0,7. Trả về tỉ lệ mất cá. */
function lossRate(ratingH: number, weightG: number, speciesId = 'tram_co', line = 1.7, n = 200): { lost: number; tore: number } {
  const rod = GEAR.rods.find((r) => r.ratingH === ratingH)!
  let lost = 0
  let tore = 0
  for (let seed = 1; seed <= n; seed++) {
    const fit = rodFit(ratingH, weightG)
    const rs = rod.strength * fit.strengthMul
    let f = initFight(speciesOf(speciesId), weightG, 9, seed * 7919, rs * line, rs, line, undefined, fit.tearChance, fit.snapChance)
    for (let t = 0; t < 300_000 && outcomeOf(f) === 'fighting'; t += 150) {
      f = { ...f, rodSide: f.fishDir === 0 ? 0 : f.fishDir === 1 ? -1 : 1 }
      f = advanceFight(f, 150, f.tension < 0.7)
    }
    if (outcomeOf(f) !== 'landable') lost++
    if (f.unhooked === 'stiff') tore++
  }
  return { lost: lost / n, tore: tore / n }
}

describe('độ H của cần (rodFit)', () => {
  it('sức cần theo hướng dẫn của chủ dự án: dưới 5H cá dưới 3 kg, 5–10H cá 3–15 kg, 12–25H cá 15–45 kg', () => {
    expect(rodMaxG(4)).toBe(3000)
    expect(rodMaxG(10)).toBe(15_000)
    expect(rodMaxG(12)).toBeGreaterThan(15_000)
    expect(rodMaxG(25)).toBe(45_000)
    for (let h = 1; h < 40; h++) expect(rodMaxG(h + 1)).toBeGreaterThan(rodMaxG(h))
    expect(rodMinG(10)).toBe(1500)
  })

  it('cá vừa sức cần thì không đổi gì (cùng seed, cùng trận kéo như trước khi có độ H)', () => {
    expect(rodFit(3, 1000)).toEqual(ROD_FITS)
    expect(rodFit(10, 8000)).toEqual(ROD_FITS)
    expect(rodFit(25, 40_000)).toEqual(ROD_FITS)
  })

  it('cần yếu: sức chịu giảm dần, cơ hội gãy mỗi nhịp vùng tăng dần, có sàn và trần', () => {
    const a = rodFit(10, 20_000)
    const b = rodFit(10, 30_000)
    const c = rodFit(10, 200_000)
    expect(a.verdict).toBe('weak')
    expect(b.strengthMul).toBeLessThan(a.strengthMul)
    expect(b.snapChance).toBeGreaterThan(a.snapChance)
    expect(c.strengthMul).toBeGreaterThan(0.3)
    expect(c.snapChance).toBeLessThanOrEqual(0.35)
    expect(a.signalMul).toBe(1)
    expect(a.tearChance).toBe(0)
  })

  it('cần quá cứng với cá nhỏ: phao báo nhỏ đi, dễ tuột lưỡi; càng nhỏ càng rõ, có trần', () => {
    const a = rodFit(10, 1000)
    const b = rodFit(10, 300)
    const c = rodFit(25, 50)
    expect(a.verdict).toBe('stiff')
    expect(b.signalMul).toBeLessThan(a.signalMul)
    expect(b.tearChance).toBeGreaterThan(a.tearChance)
    expect(c.signalMul).toBeCloseTo(0.65)
    expect(c.tearChance).toBeCloseTo(0.15)
    expect(a.strengthMul).toBe(1)
    expect(rodFit(3, 300)).toEqual(ROD_FITS)
  })

  it('kéo thật (người kéo khéo): cần 25H giữ cá 40 kg tốt hơn hẳn cần 10H; cá vừa sức thì cần không gãy', () => {
    const big10 = lossRate(10, 40_000)
    const big25 = lossRate(25, 40_000)
    expect(big10.lost).toBeGreaterThan(0.6)
    expect(big25.lost).toBeLessThan(0.3)
    // gấp rưỡi sức cần mất chừng 1/3, gấp đôi chừng một nửa, gấp ba gần hết
    expect(lossRate(6, 10_500).lost).toBeGreaterThan(0.1)
    expect(lossRate(6, 10_500).lost).toBeLessThan(0.45)
    expect(lossRate(6, 14_000).lost).toBeGreaterThan(0.35)
    expect(lossRate(6, 21_000).lost).toBeGreaterThan(0.65)
    for (const [h, w] of [[3, 2000], [6, 6000], [10, 14_000], [12, 18_000], [18, 30_000]] as const) expect(lossRate(h, w).lost, `${h}H ${w} g`).toBe(0)
  })

  it('cần 10H với cá 300 g: tuột lưỡi hơn hẳn cần tre 3H; phao báo nhỏ hơn', () => {
    const stiff = lossRate(10, 300, 'ro_phi_den', 1)
    const soft = lossRate(3, 300, 'ro_phi_den', 1)
    expect(stiff.tore).toBeGreaterThan(0.08)
    expect(soft.tore).toBe(0)
    const pond = locationOf('ho_dong_xanh')
    const amp = (rod: string) => {
      const p = newPlayer()
      const setup: Setup = setupFor({ ...p, equipped: { ...p.equipped, rod } }, pond, 27)
      let sum = 0
      let n = 0
      for (let i = 0; i < 400; i++) {
        const b = planSpeciesBite(createRng(i), pond, SPECIES, { castAt: 0, settledAt: 0, hour: 9, setup })
        if (b.weightG > 600) continue
        sum += b.signal.amp / speciesOf(b.speciesId).bite.signal.amp
        n++
      }
      return sum / n
    }
    expect(amp('can_cung_54')).toBeLessThan(amp('can_tre_36') * 0.85)
  })

  it('cần quá cứng: cùng seed vẫn ra đúng con cá, đúng mốc thời gian (chỉ phao báo nhỏ đi)', () => {
    const pond = locationOf('ho_dong_xanh')
    const p = newPlayer()
    const soft = setupFor(p, pond, 27)
    const stiff = setupFor({ ...p, equipped: { ...p.equipped, rod: 'can_san_khung' } }, pond, 27)
    for (let i = 0; i < 30; i++) {
      const a = planSpeciesBite(createRng(i), pond, SPECIES, { castAt: 0, settledAt: 0, hour: 9, setup: soft })
      const b = planSpeciesBite(createRng(i), pond, SPECIES, { castAt: 0, settledAt: 0, hour: 9, setup: { ...stiff, castBonusM: soft.castBonusM } })
      expect(b.speciesId).toBe(a.speciesId)
      expect(b.weightG).toBe(a.weightG)
      expect(b.strikeOpen).toBe(a.strikeOpen)
      expect(b.signal.amp).toBeLessThanOrEqual(a.signal.amp)
    }
  })

  it('đi qua game.ts: cần yếu thì trận kéo nhận sức cần đã giảm, cần vừa thì nguyên', () => {
    const loc = locationOf('ho_vuc_rong')
    const cfg: GameConfig = { location: loc, species: SPECIES, seed: 5, timeScale: 1 }
    const p = newPlayer()
    const hook = (rod: string) => {
      // có mồi trên lưỡi, không thì mồi rã trước khi cá tới
      const setup = { ...setupFor({ ...p, equipped: { ...p.equipped, rod } }, loc, 27), bait: { fishy: 0.5, sweet: 0.4, sour: 0.3, loose: 0.4 } }
      let s = reduce(cfg, initialState(0), { type: 'charge', t: 0 })
      s = reduce(cfg, s, { type: 'release', t: 900, hour: 9, setup })
      s = reduce(cfg, { ...s, phase: 'waiting' }, { type: 'strike', t: s.bite!.strikeOpen + 50 })
      return { fight: s.fight!, rod: GEAR.rods.find((r) => r.id === rod)! }
    }
    const weak = hook('can_tre_36')
    const fit = hook('can_san_khung')
    expect(weak.fight.weightG).toBeGreaterThanOrEqual(15_000)
    expect(weak.fight.rodStrength).toBeLessThan(weak.rod.strength)
    expect(weak.fight.surgeSnap).toBeGreaterThan(0)
    expect(fit.fight.rodStrength).toBe(fit.rod.strength)
    expect(fit.fight.surgeSnap).toBeUndefined()
  })

  it('khoảng H nên dùng của hồ: dưới là yếu, trên là cứng, hồ không ghi thì cần nào cũng được', () => {
    expect(rodSuits(3, [1, 4])).toBe('ok')
    expect(rodSuits(6, [1, 4])).toBe('stiff')
    expect(rodSuits(10, [12, 25])).toBe('weak')
    expect(rodSuits(25, undefined)).toBe('ok')
  })
})

describe('cần trong cửa hàng', () => {
  it('sức chịu tăng theo độ H và khớp 0,7 + 0,43 · ln H (lệch không quá 0,2)', () => {
    const rods = [...GEAR.rods].sort((a, b) => a.ratingH - b.ratingH)
    for (let i = 1; i < rods.length; i++) {
      expect(rods[i]!.ratingH).toBeGreaterThan(rods[i - 1]!.ratingH)
      expect(rods[i]!.strength).toBeGreaterThan(rods[i - 1]!.strength)
    }
    for (const r of rods) expect(Math.abs(r.strength - (0.7 + 0.43 * Math.log(r.ratingH))), r.id).toBeLessThanOrEqual(0.2)
    expect(rods.map((r) => r.ratingH)).toEqual([1, 3, 6, 10, 12, 15, 18, 25, 35, 50])
  })

  it('mỗi hồ có cần nên dùng bán trong cửa hàng', () => {
    for (const l of LOCATIONS) if (l.rodH) expect(GEAR.rods.some((r) => r.ratingH >= l.rodH![0] && r.ratingH <= l.rodH![1]), l.id).toBe(true)
  })
})
