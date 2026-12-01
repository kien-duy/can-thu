import { describe, expect, it } from 'vitest'
import { BAIT, floatOf, LOCATIONS, lineOf, rigOf, SPECIES } from '../content'
import { planSpeciesBite } from './bite'
import { CHUM, chumAfterThrow, chumDecay, chumFit, chumLevelsOf, chumSpeciesFactor, chumTotal, DROP_BITE_MAX, dropBiteChance, NO_CHUM } from './chum'
import { shiftAverage, type ShiftConfig } from './chumShift'
import { createRng } from './rng'
import { mixAxes, type Setup, speciesWeight } from './setup'

const pond = LOCATIONS.find((l) => l.id === 'ho_dong_xanh')!
const sp = (id: string) => SPECIES.find((s) => s.id === id)!
const roPhi = sp('ro_phi_den') // cá đáy
const chimTrang = sp('chim_trang') // cá tầng giữa

const setup = (over: Partial<Setup> = {}): Setup => ({
  bait: mixAxes(BAIT.recipes[0]!.scoops),
  rig: rigOf('can4_cau2'),
  float: floatOf('phao_nano'),
  line: lineOf('day_10'),
  depthCm: pond.bottomDepthCm,
  waterTempC: 27,
  strength: 1,
  castBonusM: 0,
  ...over,
})

describe('hai kiểu xả mồi: hàm thuần', () => {
  it('ổ đáy lên chậm, tan chậm; cột lửng lên nhanh, tan nhanh; tối đa 1', () => {
    expect(CHUM.column.perThrow).toBeGreaterThan(CHUM.bottom.perThrow)
    expect(CHUM.column.halfLifeMs).toBeLessThan(CHUM.bottom.halfLifeMs)
    expect(chumDecay('bottom', 1, 0, CHUM.bottom.halfLifeMs)).toBeCloseTo(0.5)
    expect(chumDecay('column', 1, 0, 2 * CHUM.column.halfLifeMs)).toBeCloseTo(0.25)
    expect(chumDecay('column', 0.8, 1000, 500)).toBe(0.8) // mốc trong tương lai: chưa phân rã
    expect(chumAfterThrow('column', 0.9)).toBe(1)
    expect(chumAfterThrow('bottom', 0)).toBeCloseTo(CHUM.bottom.perThrow)
    expect(chumTotal({ bottom: 0.7, column: 0.6 })).toBe(1)
  })

  it('kiểu xả hợp tầng mồi thì cá tới nhanh hơn; sai tầng thì cá mải ăn ổ, chậm hơn cả không xả', () => {
    const lying = 0
    const hanging = -10
    expect(chumFit({ bottom: 1, column: 0 }, lying)).toBe(1)
    expect(chumFit({ bottom: 0, column: 1 }, hanging)).toBe(1)
    expect(chumFit({ bottom: 0, column: 1 }, lying)).toBeLessThan(0)
    expect(chumFit({ bottom: 1, column: 0 }, hanging)).toBeLessThan(0)
    expect(chumFit(NO_CHUM, lying)).toBe(0)
    // ngưỡng treo lửng như layerFactor: −6 cm vẫn là nằm đáy
    expect(chumFit({ bottom: 1, column: 0 }, -6)).toBe(1)
    expect(chumFit({ bottom: 0.5, column: 0.5 }, lying)).toBeGreaterThan(0)
  })

  it('ổ gom loài hợp tầng, chỉ khi mồi câu ở đúng tầng của ổ', () => {
    const bottom = { bottom: 1, column: 0 }
    const column = { bottom: 0, column: 1 }
    expect(chumSpeciesFactor(roPhi, bottom, 0)).toBeGreaterThan(1)
    expect(chumSpeciesFactor(roPhi, bottom, -10)).toBe(1)
    expect(chumSpeciesFactor(chimTrang, column, -10)).toBeGreaterThan(1)
    expect(chumSpeciesFactor(chimTrang, column, 0)).toBe(1)
    expect(chumSpeciesFactor(roPhi, column, -10)).toBe(1)
    expect(speciesWeight(roPhi, 1, 1, pond, setup({ chumLevels: bottom }))).toBeGreaterThan(speciesWeight(roPhi, 1, 1, pond, setup()))
  })

  it('Setup cũ chỉ có `chum` (một số) thì coi là ổ đáy', () => {
    expect(chumLevelsOf(setup({ chum: 0.6 }))).toEqual({ bottom: 0.6, column: 0 })
    expect(chumLevelsOf(setup({ chum: 0.6, chumLevels: { bottom: 0, column: 0.2 } }))).toEqual({ bottom: 0, column: 0.2 })
    expect(chumLevelsOf(setup())).toEqual(NO_CHUM)
  })

  it('câu rơi hành trình: có cột sương, mồi treo lửng thì cá tầng giữa hay đớp ngay lúc mồi vừa rơi tới', () => {
    expect(dropBiteChance(chimTrang, { bottom: 0, column: 1 }, -10)).toBe(DROP_BITE_MAX)
    expect(dropBiteChance(chimTrang, { bottom: 0, column: 1 }, 0)).toBe(0)
    expect(dropBiteChance(roPhi, { bottom: 0, column: 1 }, -10)).toBe(0)
    expect(dropBiteChance(chimTrang, { bottom: 1, column: 0 }, -10)).toBe(0)
    const hang = { rig: rigOf('lung_10'), depthCm: pond.bottomDepthCm - 10 }
    const quick = (s: Setup) => {
      const rng = createRng(11)
      let n = 0
      for (let i = 0; i < 400; i++) {
        const p = planSpeciesBite(rng, pond, SPECIES, { castAt: 0, settledAt: 3000, hour: 10, setup: s })
        if (!p.empty && p.nibbleStart <= 3000 + 2000 && sp(p.speciesId).layer !== 'bottom') n++
      }
      return n
    }
    expect(quick(setup({ ...hang }))).toBe(0) // không có cột: luôn phải chờ ít nhất waitSec
    expect(quick(setup({ ...hang, chumLevels: { bottom: 0, column: 1 } }))).toBeGreaterThan(10)
  })

  it('không xả thì kế hoạch cá cắn y như trước (không rút thêm số ngẫu nhiên)', () => {
    const a = planSpeciesBite(createRng(7), pond, SPECIES, { castAt: 0, settledAt: 3000, hour: 10, setup: setup() })
    const b = planSpeciesBite(createRng(7), pond, SPECIES, { castAt: 0, settledAt: 3000, hour: 10, setup: setup({ chumLevels: NO_CHUM }) })
    expect(b).toEqual(a)
  })
})

/**
 * Cân bằng: mô phỏng ca 2 giờ của người chơi chăm (chumShift.ts), 60 ca mỗi cấu hình. Số "trước" đo bằng chính
 * script này trên main d0db6f4 (một kiểu xả: +0,35 mỗi nắm, nửa đời 10 phút, tốn 3 lần móc, tác dụng như nhau ở mọi tầng):
 *
 *   cấu hình                         không xả   trước (xả)   đúng kiểu   sai kiểu   đúng/sai
 *   Hồ Đồng Xanh, mồi nằm đáy           30,6       35,8       36,8 đáy    27,3 cột    1,35
 *   Hồ Đồng Xanh, lửng 10 cm            25,6       30,6       31,5 cột    23,2 đáy    1,36
 *   Bến sông làng, nằm đáy, cám thơm    27,6       33,7       33,9 đáy    23,4 cột    1,45
 *   Hồ núi Mây, lửng 10 cm, mè trắng    13,9       20,0       22,0 cột    10,9 đáy    2,02
 *
 * Lần móc tốn cho xả mồi mỗi giờ: trước ~22; ổ đáy ~18, cột lửng ~20.
 */
describe('hai kiểu xả mồi: cân bằng một ca', () => {
  const cases: { name: string; c: Omit<ShiftConfig, 'mode'>; right: 'bottom' | 'column'; before: number }[] = [
    { name: 'Hồ Đồng Xanh, nằm đáy', c: { locId: 'ho_dong_xanh', recipeId: 'ro_phi', rigId: 'can4_cau2', offsetCm: 0 }, right: 'bottom', before: 35.8 },
    { name: 'Hồ Đồng Xanh, lửng', c: { locId: 'ho_dong_xanh', recipeId: 'ro_phi', rigId: 'lung_10', offsetCm: -10 }, right: 'column', before: 30.6 },
    { name: 'Bến sông làng, nằm đáy', c: { locId: 'ben_song_lang', recipeId: 'cam_thom', rigId: 'can4_cau2', offsetCm: 0 }, right: 'bottom', before: 33.7 },
    { name: 'Hồ núi Mây, lửng', c: { locId: 'ho_nui_may', recipeId: 'me_trang_toi', rigId: 'lung_10', offsetCm: -10 }, right: 'column', before: 20.0 },
  ]
  for (const k of cases) {
    it(`${k.name}: xả đúng kiểu ≈ trước (±15 %), hơn sai kiểu ≥ 1,3 lần`, { timeout: 30_000 }, () => {
      const wrong = k.right === 'bottom' ? 'column' : 'bottom'
      const r = shiftAverage({ ...k.c, mode: k.right }).fishPerHour
      const w = shiftAverage({ ...k.c, mode: wrong }).fishPerHour
      expect(r / w).toBeGreaterThanOrEqual(1.3)
      expect(r / k.before).toBeGreaterThan(0.95)
      expect(r / k.before).toBeLessThan(1.15)
    })
  }
})
