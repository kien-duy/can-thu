import { describe, expect, it } from 'vitest'
import { BAIT, GEAR, hookOf, liveBaitOf, locationOf, SPECIES, speciesOf } from '../content'
import { biteOdds } from './bite'
import { baitFactor, baitMatch, mixAxes, NO_BAIT_FACTOR, PREDATOR_ON_MIX, type Setup } from './setup'

const pond = locationOf('ho_dong_xanh')
const recipe = (id: string) => mixAxes(BAIT.recipes.find((r) => r.id === id)!.scoops)
const giun = liveBaitOf('giun')!
const tom = liveBaitOf('tom_song')!

function setup(over: Partial<Setup> = {}): Setup {
  const rig = GEAR.rigs.find((r) => r.id === GEAR.starter.rig)!
  return {
    bait: recipe('ro_phi'),
    rig,
    float: GEAR.floats[0]!,
    line: GEAR.lines[0]!,
    depthCm: pond.bottomDepthCm + rig.bottomOffsetCm,
    waterTempC: 27,
    strength: 1,
    castBonusM: 0,
    hook: hookOf('luoi_5'),
    ...over,
  }
}
const withLive = (l: typeof giun) => setup({ bait: l.axes, live: l })

describe('cách ăn của loài (diet)', () => {
  it('lóc, trê, hồng vỹ săn mồi; trắm cỏ, mè hoa, mè trắng, mè vinh ăn thực vật, ăn lọc; còn lại ăn tạp', () => {
    for (const id of ['loc', 'tre', 'hong_vy']) expect(speciesOf(id).diet, id).toBe('predator')
    for (const id of ['tram_co', 'me_hoa', 'me_trang', 'me_vinh']) expect(speciesOf(id).diet, id).toBe('grazer')
    for (const id of ['chep', 'ro_phi_den', 'diec', 'tra', 'tai_tuong']) expect(speciesOf(id).diet, id).toBe('omnivore')
  })
})

describe('hệ số mồi: mồi trộn và mồi sống', () => {
  it('mồi trộn: cá không săn mồi tính y như trước (0,3 + 1,7 × hợp vị²)', () => {
    const s = setup()
    for (const sp of SPECIES.filter((x) => x.diet !== 'predator')) expect(baitFactor(sp, s), sp.id).toBeCloseTo(0.3 + 1.7 * baitMatch(sp, s.bait!, 27) ** 2)
    expect(baitFactor(speciesOf('chep'), setup({ bait: null }))).toBe(NO_BAIT_FACTOR)
  })

  it('cá săn mồi gần như không ăn mồi trộn, kể cả mồi tanh hợp vị', () => {
    const lo = speciesOf('loc')
    const s = setup({ bait: recipe('giun') })
    expect(baitMatch(lo, s.bait!, 27)).toBeGreaterThan(0.6)
    expect(baitFactor(lo, s)).toBeCloseTo((0.3 + 1.7 * baitMatch(lo, s.bait!, 27) ** 2) * PREDATOR_ON_MIX)
    expect(baitFactor(lo, s)).toBeLessThan(0.1)
  })

  it('mồi sống: cá săn mồi ăn rất mạnh, cá ăn tạp ăn vừa, cá ăn thực vật không ăn', () => {
    for (const l of [giun, tom]) {
      const s = withLive(l)
      for (const id of ['loc', 'tre', 'hong_vy']) expect(baitFactor(speciesOf(id), s), `${l.id} ${id}`).toBeGreaterThanOrEqual(1.4)
      for (const id of ['chep', 'ro_phi_den']) {
        const f = baitFactor(speciesOf(id), s)
        expect(f, `${l.id} ${id}`).toBeGreaterThan(0.3)
        expect(f, `${l.id} ${id}`).toBeLessThan(1)
      }
      for (const id of ['tram_co', 'me_hoa', 'me_trang', 'me_vinh']) expect(baitFactor(speciesOf(id), s), `${l.id} ${id}`).toBe(0)
    }
    // tôm sống mạnh hơn giun với cá săn mồi, kém hơn với cá ăn tạp
    expect(tom.appeal.predator).toBeGreaterThan(giun.appeal.predator)
    expect(tom.appeal.omnivore).toBeLessThan(giun.appeal.omnivore)
  })

  it('ở Hồ Đồng Xanh: móc giun thì cá săn mồi cắn nhiều gấp mấy chục lần mồi trộn (mồi trộn: hầu như không)', () => {
    const share = (s: Setup) => {
      let sum = 0
      for (let h = 0; h < 24; h++) {
        const odds = biteOdds(pond, SPECIES, h, s)
        for (const id of ['loc', 'tre']) sum += (odds.get(id) ?? 0) / 24 // hồng vỹ chuyển sang Hồ Vực Rồng
      }
      return sum
    }
    const live = share(withLive(giun))
    const mixed = share(setup())
    console.log(`[mồi sống] Hồ Đồng Xanh, phần lượt cắn của cá săn mồi: giun ${(live * 100).toFixed(1)} %, mồi rô phi ${(mixed * 100).toFixed(2)} %`)
    expect(live).toBeGreaterThan(0.12)
    expect(mixed).toBeLessThan(0.01)
    expect(live).toBeGreaterThan(mixed * 30)
    // cá ăn cỏ, ăn lọc không bao giờ cắn mồi sống
    for (let h = 0; h < 24; h++) for (const id of ['me_vinh']) expect(biteOdds(pond, SPECIES, h, withLive(giun)).get(id)).toBe(0) // trắm cỏ, mè hoa đã sang Hồ Đầm Sen
  })
})
