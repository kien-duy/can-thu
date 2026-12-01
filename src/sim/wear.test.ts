import { describe, expect, it } from 'vitest'
import { speciesOf } from '../content'
import { advanceFight, type FightState, initFight, OVERLOAD_MS, STRAIN_TENSION } from './fight'
import { fightWear, NEAR_BREAK_MS, repairCost, REPAIR_SHARE, WEAR_BASE, WEAR_NEAR_BREAK, WEAR_PER_SIZE, WEAR_SIZE_CAP, wearDown } from './wear'

const clean = { weightG: 600, rodStrength: 1, strainMs: 0, overTotalMs: 0, maxOverloadMs: 0 }

describe('fightWear: cần mòn theo sức cá giật', () => {
  it('cá cỡ thường (600 g) trên cần tre, kéo êm: mòn 1 điểm', () => {
    expect(fightWear(clean)).toBe(1)
  })
  it('cá nhỏ vẫn mòn ít nhất phần cơ bản; cá to mòn nhiều hơn, có trần', () => {
    expect(fightWear({ ...clean, weightG: 0 })).toBe(WEAR_BASE)
    expect(fightWear({ ...clean, weightG: 2400 })).toBeGreaterThan(fightWear(clean))
    expect(fightWear({ ...clean, weightG: 50_000 })).toBe(WEAR_BASE + WEAR_PER_SIZE * WEAR_SIZE_CAP)
  })
  it('cần khoẻ hơn thì cùng con cá mòn ít hơn', () => {
    const fish = { ...clean, weightG: 3000 }
    expect(fightWear({ ...fish, rodStrength: 1.7 })).toBeLessThan(fightWear({ ...fish, rodStrength: 1.3 }))
    expect(fightWear({ ...fish, rodStrength: 1.3 })).toBeLessThan(fightWear({ ...fish, rodStrength: 1 }))
  })
  it('dây căng lâu và quá tải làm mòn thêm', () => {
    expect(fightWear({ ...clean, strainMs: 4000 })).toBeCloseTo(1 + 2, 5)
    expect(fightWear({ ...clean, overTotalMs: 200 })).toBeCloseTo(1 + 2, 5)
  })
  it('suýt gãy (quá tải liên tục gần OVERLOAD_MS) mòn thêm một khoản lớn', () => {
    expect(NEAR_BREAK_MS).toBeLessThan(OVERLOAD_MS)
    const near = fightWear({ ...clean, overTotalMs: 300, maxOverloadMs: 300 })
    const notNear = fightWear({ ...clean, overTotalMs: 300, maxOverloadMs: 150 })
    expect(near - notNear).toBeCloseTo(WEAR_NEAR_BREAK, 5)
  })
  it('sổ ghi cũ (không có trường mới) coi như kéo êm', () => {
    expect(fightWear({ weightG: 600, rodStrength: 1 })).toBe(1)
  })
})

describe('wearDown, repairCost', () => {
  it('độ bền không âm, làm tròn 0,1', () => {
    expect(wearDown(5, 7)).toBe(0)
    expect(wearDown(10, 1.04)).toBe(9)
    expect(wearDown(10, 0.25)).toBe(9.8)
  })
  it('giá sửa tỉ lệ với phần mòn và giá cần, ít nhất 1 xu, cần miễn phí hoặc còn nguyên thì 0', () => {
    expect(repairCost(1000, 100, 0)).toBe(1000 * REPAIR_SHARE)
    expect(repairCost(1000, 100, 50)).toBe(500 * REPAIR_SHARE)
    expect(repairCost(1000, 100, 99.9)).toBe(1)
    expect(repairCost(1000, 100, 100)).toBe(0)
    expect(repairCost(0, 8, 1)).toBe(0)
  })
})

describe('trận kéo ghi lại sức cần phải gánh', () => {
  const chep = speciesOf('chep')
  it('ghì liên tục cá to: có căng nặng, quá tải, lần quá tải dài nhất', () => {
    const f = advanceFight(initFight(chep, 5000, 7, 3, 1, 1, 1), 60_000, true)
    expect(f.peakTension).toBeGreaterThanOrEqual(1)
    expect(f.strainMs).toBeGreaterThan(0)
    expect(f.overTotalMs).toBeGreaterThanOrEqual(OVERLOAD_MS)
    expect(f.maxOverloadMs).toBeGreaterThanOrEqual(OVERLOAD_MS)
  })
  it('thả tay suốt với cá nhỏ: không căng tới STRAIN_TENSION', () => {
    const f = advanceFight(initFight(speciesOf('ro_phi_den'), 200, 7, 3, 1.7, 1.7, 1), 5000, false)
    expect(f.peakTension!).toBeLessThan(STRAIN_TENSION)
    expect(f.strainMs).toBe(0)
    expect(f.overTotalMs).toBe(0)
  })
  it('sổ ghi không ảnh hưởng trận kéo: cùng seed, sổ ghi khác nhau, diễn biến y hệt', () => {
    const base = initFight(chep, 2500, 9, 17)
    const preset: FightState = { ...base, peakTension: 0.99, strainMs: 99_999, overTotalMs: 12_345, maxOverloadMs: 350 }
    const a = advanceFight(base, 20_000, true)
    const b = advanceFight(preset, 20_000, true)
    const core = (f: FightState) => ({ d: f.distanceM, s: f.stamina, t: f.tension, o: f.overloadMs, e: f.elapsedMs, rng: f.rng })
    expect(core(b)).toEqual(core(a))
  })
})
