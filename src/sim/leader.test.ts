import { describe, expect, it } from 'vitest'
import { lineOf, rodOf, SPECIES, speciesOf, type Species } from '../content'
import { sampleWeight } from './bite'
import { advanceFight, brokenPart, effectiveStrength, type FightState, initFight, leaderStrength, outcomeOf, STEP_MS } from './fight'
import { createRng } from './rng'

/** Người kéo đúng bài (như economy.ts): dòng cần ngược phía cá chạy, ghì khi dây căng dưới 0,7, quá thì thả tay. */
function play(f0: FightState): FightState {
  let f = f0
  for (let i = 0; i < 6000; i++) {
    const side = f.fishDir === 0 ? 0 : f.fishDir === 1 ? -1 : 1
    f = advanceFight({ ...f, rodSide: side }, STEP_MS, f.tension < 0.7)
    if (outcomeOf(f) !== 'fighting') return f
  }
  return f
}

/** Tỉ lệ đứt thẻo trên `n` trận với cần tre 3m6 (sức 1) và dây `lineId`, cân nặng rút như sim. */
function snapRate(s: Species, lineId: string, n = 300): number {
  const rod = rodOf('can_tre_36').strength
  const line = lineOf(lineId).strength
  let broke = 0
  for (let i = 0; i < n; i++) {
    const w = sampleWeight(createRng(i * 31 + 7), s)
    const f = play(initFight(s, w, 7, i * 977 + 1, rod * line, rod, line))
    if (outcomeOf(f) === 'broke' && brokenPart(f) === 'line') broke++
  }
  return broke / n
}

describe('cắn thẻo (leaderWear)', () => {
  it('cá săn mồi có leaderWear, cá khác không (trừ piranha: ăn tạp nhưng răng cạo đứt thẻo)', () => {
    for (const id of ['loc', 'tre', 'hong_vy', 'piranha']) expect(speciesOf(id).leaderWear, id).toBeGreaterThan(0)
    for (const s of SPECIES.filter((x) => x.diet !== 'predator' && x.id !== 'piranha')) expect(s.leaderWear, s.id).toBe(0)
  })

  it('lóc và hồng vỹ đứt dây 1.0 nhiều hơn hẳn dây 2.5', () => {
    for (const id of ['loc', 'hong_vy']) {
      const s = speciesOf(id)
      const thin = snapRate(s, 'day_10')
      const thick = snapRate(s, 'day_25')
      const noWear = snapRate({ ...s, leaderWear: 0 }, 'day_10')
      console.log(`[thẻo] ${id}: dây 1.0 đứt ${(thin * 100).toFixed(1)} %, dây 2.5 ${(thick * 100).toFixed(1)} %, dây 1.0 không cắn thẻo ${(noWear * 100).toFixed(1)} %`)
      expect(thin, id).toBeGreaterThan(0.08)
      expect(thin, id).toBeGreaterThan(thick * 5 + 0.05)
      expect(thin, id).toBeGreaterThan(noWear + 0.05)
    }
  })

  it('cá không săn mồi: trận kéo y như trước (không có trường thẻo, cùng kết quả từng bước)', () => {
    for (const id of ['chep', 'ro_phi_den', 'tram_co', 'me_hoa']) {
      const s = speciesOf(id)
      const a = play(initFight(s, s.typicalG * 2, 7, 42, 1, 1, 1))
      expect(a.leaderLoss, id).toBeUndefined()
      expect(a.leaderWear, id).toBeUndefined()
      expect(effectiveStrength(a)).toBe(a.strength)
    }
  })

  it('thẻo mòn dần theo thời gian, có sàn; sức cả bộ giảm theo', () => {
    const s = speciesOf('hong_vy')
    let f = initFight(s, 9000, 7, 5, 1.7, 1, 1.7)
    expect(f.leaderLoss).toBe(0)
    let prev = 0
    for (let i = 0; i < 20; i++) {
      f = advanceFight({ ...f, overloadMs: 0, distanceM: 7 }, 1000, false)
      expect(f.leaderLoss!).toBeGreaterThan(prev)
      prev = f.leaderLoss!
    }
    expect(effectiveStrength(f)).toBeLessThan(f.strength)
    expect(leaderStrength({ lineStrength: 1, leaderLoss: 99 })).toBeCloseTo(0.2)
  })

  it('thẻo mòn yếu hơn cần thì quá tải là đứt thẻo', () => {
    const f = initFight(speciesOf('loc'), 1200, 7, 1, 1.3, 1, 1.3)
    expect(brokenPart(f)).toBe('rod')
    expect(brokenPart({ ...f, leaderLoss: 0.5 })).toBe('line')
  })
})
