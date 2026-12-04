import { describe, expect, it } from 'vitest'
import { BAIT, floatOf, LOCATIONS, lineOf, rigOf, SPECIES } from '../content'
import { planSpeciesBite } from './bite'
import {
  CHUM,
  chumAfterThrow,
  chumAtCast,
  chumDecay,
  chumHalfLifeMs,
  chumFit,
  chumLevelsOf,
  chumHit,
  chumReach,
  chumReachRadiusM,
  CHUM_HIT_REACH,
  chumSpeciesFactor,
  chumSpotAfterThrow,
  chumTarget,
  chumThrowM,
  chumTotal,
  DROP_BITE_MAX,
  dropBiteChance,
  NO_CHUM,
} from './chum'
import { shiftAverage, type ShiftConfig } from './chumShift'
import { createRng } from './rng'
import { mixAxes, type Setup, speciesWeight } from './setup'
import { GAME_SPEED } from './speed'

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
    expect(chumDecay('bottom', 1, 0, chumHalfLifeMs('bottom'))).toBeCloseTo(0.5)
    expect(chumDecay('column', 1, 0, 2 * chumHalfLifeMs('column'))).toBeCloseTo(0.25)
    expect(chumDecay('column', 0.8, 1000, 500)).toBe(0.8) // mốc trong tương lai: chưa phân rã
    expect(chumAfterThrow('column', 0.9)).toBe(1)
    expect(chumAfterThrow('bottom', 0)).toBeCloseTo(CHUM.bottom.perThrow)
    expect(chumTotal({ bottom: 0.7, column: 0.6 })).toBe(1)
  })

  it('ổ tan nhanh gấp GAME_SPEED theo giờ thật: ổ đáy 15 phút game = 7,5 phút thật', () => {
    expect(GAME_SPEED).toBe(2)
    expect(chumHalfLifeMs('bottom')).toBe(CHUM.bottom.halfLifeMs / GAME_SPEED)
    expect(chumHalfLifeMs('column')).toBe(CHUM.column.halfLifeMs / GAME_SPEED)
    expect(chumDecay('bottom', 1, 0, CHUM.bottom.halfLifeMs / GAME_SPEED)).toBeCloseTo(0.5)
    // timeScale 1 = tính theo giờ game (mô phỏng cân bằng chumShift.ts)
    expect(chumDecay('bottom', 1, 0, CHUM.bottom.halfLifeMs, 1)).toBeCloseTo(0.5)
  })

  it('kiểu xả hợp tầng mồi thì cá tới nhanh hơn; sai tầng thì như không xả (không âm)', () => {
    const lying = 0
    const hanging = -10
    expect(chumFit({ bottom: 1, column: 0 }, lying)).toBe(1)
    expect(chumFit({ bottom: 0, column: 1 }, hanging)).toBe(1)
    expect(chumFit({ bottom: 0, column: 1 }, lying)).toBe(0)
    expect(chumFit({ bottom: 1, column: 0 }, hanging)).toBe(0)
    expect(chumFit(NO_CHUM, lying)).toBe(0)
    // ngưỡng treo lửng như layerFactor: −6 cm vẫn là nằm đáy
    expect(chumFit({ bottom: 1, column: 0 }, -6)).toBe(1)
    expect(chumFit({ bottom: 0.5, column: 0.5 }, lying)).toBe(0.5)
  })

  it('chỗ ổ: trong 1 m hưởng trọn, giảm mượt, lệch từ 4 m là như không có ổ', () => {
    expect(chumReach(0)).toBe(1)
    expect(chumReach(1)).toBe(1)
    expect(chumReach(-0.8)).toBe(1)
    expect(chumReach(2.5)).toBeCloseTo(0.5)
    expect(chumReach(-2.5)).toBeCloseTo(0.5)
    expect(chumReach(4)).toBe(0)
    expect(chumReach(9)).toBe(0)
    // giảm dần đều, không nhảy bậc
    let prev = 1
    for (let d = 0; d <= 4.001; d += 0.1) {
      const r = chumReach(d)
      expect(r).toBeLessThanOrEqual(prev)
      expect(prev - r).toBeLessThan(0.06)
      prev = r
    }
  })

  it('mức ổ ở chỗ phao rơi: mỗi kiểu theo chỗ ổ của kiểu đó; chưa biết chỗ (bản lưu cũ) thì hưởng trọn', () => {
    const l = { bottom: 0.8, column: 0.6 }
    expect(chumAtCast(l, { bottom: 7, column: 5 }, 7)).toEqual({ bottom: 0.8, column: 0.6 * chumReach(2) })
    expect(chumAtCast(l, { bottom: 7 }, 12)).toEqual({ bottom: 0, column: 0.6 })
    expect(chumAtCast(l, undefined, 12)).toEqual(l)
  })

  it('chỗ xả: chỗ phao lần quăng gần nhất, chưa quăng thì giữa tầm quăng; xả thêm thì ổ dịch theo độ đậm', () => {
    expect(chumThrowM([5, 9], 8.2)).toBe(8.2)
    expect(chumThrowM([5, 9])).toBe(7)
    expect(chumSpotAfterThrow(0, 5, 0.3, 9)).toBe(9) // ổ cũ tan hết
    expect(chumSpotAfterThrow(0.5, undefined, 0.3, 9)).toBe(9) // chưa biết chỗ ổ cũ
    expect(chumSpotAfterThrow(0.3, 5, 0.3, 9)).toBeCloseTo(7)
    expect(chumSpotAfterThrow(0.9, 5, 0.3, 9)).toBeCloseTo(6)
  })

  it('ổ chỉ cho người chơi: ưu tiên kiểu hợp tầng mồi, ổ nhạt hay chưa biết chỗ thì bỏ', () => {
    const spots = { bottom: 6, column: 8 }
    expect(chumTarget({ bottom: 0.5, column: 0.5 }, spots, 0)).toEqual({ mode: 'bottom', atM: 6 })
    expect(chumTarget({ bottom: 0.5, column: 0.5 }, spots, -10)).toEqual({ mode: 'column', atM: 8 })
    expect(chumTarget({ bottom: 0.5, column: 0.01 }, spots, -10)).toEqual({ mode: 'bottom', atM: 6 })
    expect(chumTarget({ bottom: 0.01, column: 0.01 }, spots, 0)).toBeNull()
    expect(chumTarget({ bottom: 0.5, column: 0 }, {}, 0)).toBeNull()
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
    expect(dropBiteChance(chimTrang, { bottom: 0, column: 1 }, -10)).toBeCloseTo(DROP_BITE_MAX * chimTrang.dropFeeder)
    expect(dropBiteChance(chimTrang, { bottom: 0, column: 1 }, -10)).toBeGreaterThan(0)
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

  it('dropFeeder: mè, tra ưa mồi rơi nhất, trắm cỏ vừa, cá đáy không; cột càng đậm càng nhiều', () => {
    const col = { bottom: 0, column: 1 }
    for (const id of ['me_hoa', 'me_trang', 'tra']) expect(sp(id).dropFeeder, id).toBe(1)
    expect(sp('tram_co').dropFeeder).toBeGreaterThan(0.3)
    expect(sp('tram_co').dropFeeder).toBeLessThan(sp('me_hoa').dropFeeder)
    for (const s of SPECIES.filter((x) => x.layer === 'bottom')) expect(dropBiteChance(s, col, -10), s.id).toBe(0)
    expect(dropBiteChance(sp('tra'), col, -10)).toBe(DROP_BITE_MAX)
    expect(dropBiteChance(sp('tra'), col, -10)).toBeGreaterThan(dropBiteChance(sp('tram_co'), col, -10))
    expect(dropBiteChance(sp('tra'), { bottom: 0, column: 0.5 }, -10)).toBeCloseTo(DROP_BITE_MAX / 2)
  })

  it('dropFeeder cao hơn thì nhiều lượt đớp mồi rơi hơn dưới cột; không có cột thì không có lượt nào', () => {
    // một hồ thử chỉ có một loài tầng giữa, để đếm đúng lượt của loài đó
    const only = (id: string) => ({ ...pond, species: [{ id, weight: 1 }] })
    const hang = { rig: rigOf('lung_10'), depthCm: pond.bottomDepthCm - 10 }
    const drops = (s: (typeof SPECIES)[number], levels: { bottom: number; column: number }) => {
      const rng = createRng(29)
      let n = 0
      for (let i = 0; i < 2000; i++) {
        const p = planSpeciesBite(rng, only(s.id), [s], { castAt: 0, settledAt: 3000, hour: 10, setup: setup({ ...hang, chumLevels: levels }) })
        if (!p.empty && p.nibbleStart <= 3000 + 2000) n++
      }
      return n
    }
    const col = { bottom: 0, column: 1 }
    const hi = { ...sp('tra'), dropFeeder: 1 }
    const lo = { ...sp('tra'), dropFeeder: 0.3 }
    const none = { ...sp('tra'), dropFeeder: 0 }
    const [nHi, nLo, nNone] = [drops(hi, col), drops(lo, col), drops(none, col)]
    expect(nHi).toBeGreaterThan(nLo * 2)
    expect(nLo).toBeGreaterThan(nNone)
    expect(nNone).toBe(0)
    expect(drops(hi, NO_CHUM)).toBe(0)
    expect(drops(hi, { bottom: 1, column: 0 })).toBe(0)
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
 *
 * 2026-12-01, chủ dự án chốt: xả sai tầng chỉ phí lần móc, như không xả (bỏ OFF_LAYER −0,6); ổ có chỗ, quăng lệch
 * ổ thì hưởng ít đi (chumReach). Đo lại (đúng kiểu / sai kiểu / không xả; đúng kiểu mà quăng lệch ổ 2 / 3 / 4 m):
 *
 *   Hồ Đồng Xanh, mồi nằm đáy           36,8 / 30,0 / 30,6;  34,9 / 31,9 / 30,5
 *   Hồ Đồng Xanh, lửng 10 cm            31,5 / 25,5 / 25,6;  29,6 / 26,6 / 25,1
 *   Bến sông làng, nằm đáy, cám thơm    33,9 / 27,0 / 27,6;  31,9 / 28,8 / 27,4
 *   Hồ núi Mây, lửng 10 cm, mè trắng    22,0 / 13,9 / 13,9;  20,3 / 16,2 / 13,6
 *
 * Sai kiểu thấp hơn không xả chút ít chỉ vì mất mấy giây ném mồi.
 *
 * 2026-12-04, cân bằng lại 6 hồ: cá ở Bến sông làng tới sau 20–90 s (trước 30–120), hồ núi Mây 35–130 s (trước 45–160),
 * nên mốc "trước" của hai hồ này đo lại bằng xả đúng kiểu (đúng kiểu / sai kiểu / không xả; lệch ổ 2 / 4 m):
 *
 *   Bến sông làng, nằm đáy, cám thơm    38,9 / 31,6 / 32,4;  36,9 / 32,1
 *   Hồ núi Mây, lửng 10 cm, mè trắng    24,2 / 18,0 / 18,2;  22,6 / 17,8
 */
describe('hai kiểu xả mồi: cân bằng một ca', () => {
  const cases: { name: string; c: Omit<ShiftConfig, 'mode'>; right: 'bottom' | 'column'; before: number }[] = [
    { name: 'Hồ Đồng Xanh, nằm đáy', c: { locId: 'ho_dong_xanh', recipeId: 'ro_phi', rigId: 'can4_cau2', offsetCm: 0 }, right: 'bottom', before: 35.8 },
    { name: 'Hồ Đồng Xanh, lửng', c: { locId: 'ho_dong_xanh', recipeId: 'ro_phi', rigId: 'lung_10', offsetCm: -10 }, right: 'column', before: 30.6 },
    { name: 'Bến sông làng, nằm đáy', c: { locId: 'ben_song_lang', recipeId: 'cam_thom', rigId: 'can4_cau2', offsetCm: 0 }, right: 'bottom', before: 38.9 },
    { name: 'Hồ núi Mây, lửng', c: { locId: 'ho_nui_may', recipeId: 'me_trang_toi', rigId: 'lung_10', offsetCm: -10 }, right: 'column', before: 24.2 },
  ]
  for (const k of cases) {
    it(`${k.name}: xả đúng kiểu ≈ trước (±15 %), sai kiểu ≈ không xả, quăng lệch ổ 4 m ≈ không xả`, { timeout: 30_000 }, () => {
      const wrong = k.right === 'bottom' ? 'column' : 'bottom'
      const r = shiftAverage({ ...k.c, mode: k.right }).fishPerHour
      const w = shiftAverage({ ...k.c, mode: wrong }).fishPerHour
      const none = shiftAverage({ ...k.c, mode: null }).fishPerHour
      const near = shiftAverage({ ...k.c, mode: k.right, missM: 2 }).fishPerHour
      const far = shiftAverage({ ...k.c, mode: k.right, missM: 4 }).fishPerHour
      expect(r / w).toBeGreaterThanOrEqual(1.15)
      expect(w / none).toBeGreaterThan(0.95)
      expect(w / none).toBeLessThan(1.03)
      expect(near).toBeLessThan(r)
      expect(near).toBeGreaterThan(far)
      expect(far / none).toBeGreaterThan(0.95)
      expect(far / none).toBeLessThan(1.03)
      expect(r / k.before).toBeGreaterThan(0.95)
      expect(r / k.before).toBeLessThan(1.15)
    })
  }
})

describe('ngưỡng "trúng ổ"', () => {
  it('bán kính trúng ổ là chỗ chumReach còn đúng 90 %, khoảng 1,59 m', () => {
    const r = chumReachRadiusM()
    expect(r).toBeCloseTo(1.587, 2)
    expect(chumReach(r)).toBeCloseTo(CHUM_HIT_REACH, 6)
    expect(chumReach(-r)).toBeCloseTo(CHUM_HIT_REACH, 6)
  })

  it('ngược đúng chumReach ở mọi mức', () => {
    for (const reach of [0.05, 0.25, 0.5, 0.75, 0.99]) expect(chumReach(chumReachRadiusM(reach))).toBeCloseTo(reach, 6)
    expect(chumReachRadiusM(1)).toBe(1)
    expect(chumReachRadiusM(0)).toBe(4)
  })

  it('chumHit khớp ngưỡng 90 % ở cả hai phía ổ', () => {
    for (let d = -4; d <= 4; d += 0.01) expect(chumHit(d)).toBe(chumReach(d) >= CHUM_HIT_REACH - 1e-9)
    expect(chumHit(1.5)).toBe(true)
    expect(chumHit(-1.7)).toBe(false)
  })
})
