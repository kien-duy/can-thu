import { describe, expect, it } from 'vitest'
import { AXES, type Axes, BAIT, floatOf, GEAR, LOCATIONS, lineOf, locationOf, rigOf, rodOf, SPECIES, type Species, speciesOf } from '../content'
import { planSpeciesBite } from './bite'
import { advanceFight, initFight, outcomeOf } from './fight'
import { createRng } from './rng'
import { baitMatch, effectivePrefs, mixAxes, type Setup, signalScale, tempFactor, warmth } from './setup'

const loc = LOCATIONS[0]!
const NEUTRAL = BAIT.tempShift.neutralC
const recipe = (id: string) => mixAxes(BAIT.recipes.find((r) => r.id === id)!.scoops)

function setup(over: Partial<Setup> = {}): Setup {
  return {
    bait: recipe('ro_phi'),
    rig: rigOf('can4_cau2'),
    float: floatOf('phao_nano'),
    line: lineOf('day_10'),
    depthCm: loc.bottomDepthCm,
    waterTempC: 27,
    strength: 1,
    castBonusM: 0,
    ...over,
  }
}

/** Tỉ lệ từng loài qua N lần quăng. */
function share(s: Setup, n = 3000, hour = 12) {
  const rng = createRng(99)
  const count: Record<string, number> = {}
  let waitMs = 0
  for (let i = 0; i < n; i++) {
    const p = planSpeciesBite(rng, loc, SPECIES, { castAt: 0, settledAt: 0, hour, setup: s })
    count[p.speciesId] = (count[p.speciesId] ?? 0) + 1
    waitMs += p.nibbleStart
  }
  const frac = (id: string) => (count[id] ?? 0) / n
  return { frac, meanWaitS: waitMs / n / 1000 }
}

describe('mồi', () => {
  it('bài gợi ý hợp đúng loài nó nhắm tới hơn các loài khác', () => {
    for (const r of BAIT.recipes) {
      const axes = mixAxes(r.scoops)
      for (const target of r.for) {
        const mine = baitMatch(speciesOf(target), axes, NEUTRAL)
        const others = SPECIES.filter((s) => !r.for.includes(s.id)).map((s) => baitMatch(s, axes, NEUTRAL))
        expect(mine, `${r.id} → ${target}`).toBeGreaterThan(Math.min(...others))
        expect(mine, `${r.id} → ${target}`).toBeGreaterThan(0.6)
      }
    }
  })
  it('mồi thơm ngọt làm chép, diếc lên nhiều hơn hẳn so với mồi tanh', () => {
    const sweet = share(setup({ bait: recipe('chep_thom') }))
    const fishy = share(setup({ bait: recipe('ro_phi') }))
    expect(sweet.frac('chep') + sweet.frac('diec')).toBeGreaterThan(1.5 * (fishy.frac('chep') + fishy.frac('diec')))
  })
  it('không có mồi thì cá tới rất chậm', () => {
    expect(share(setup({ bait: null }), 500).meanWaitS).toBeGreaterThan(2 * share(setup(), 500).meanWaitS)
  })
})

describe('cân phao, độ sâu', () => {
  it('câu lửng kéo mè, trắm, chim trắng lên; cá đáy ít đi', () => {
    const bottom = share(setup())
    const mid = share(setup({ rig: rigOf('lung_10'), depthCm: loc.bottomDepthCm - 10 }))
    const midIds = ['me_hoa', 'tram_co', 'chim_trang']
    const sum = (r: typeof bottom, ids: string[]) => ids.reduce((a, id) => a + r.frac(id), 0)
    expect(sum(mid, midIds)).toBeGreaterThan(1.5 * sum(bottom, midIds))
    expect(mid.frac('ro_phi_den')).toBeLessThan(bottom.frac('ro_phi_den'))
  })
  it('chưa dò đáy (treo ngắn 30 cm) thì cá đáy hiếm hẳn', () => {
    const sounded = share(setup())
    const unsounded = share(setup({ depthCm: null }))
    expect(unsounded.frac('ro_phi_den')).toBeLessThan(0.7 * sounded.frac('ro_phi_den'))
  })
  it('để mồi nằm đáy quá sâu thì phao lụt, báo nhỏ; phao cỏ lau báo to hơn', () => {
    expect(signalScale(loc, setup({ depthCm: loc.bottomDepthCm + 25 }))).toBeLessThan(signalScale(loc, setup()))
    expect(signalScale(loc, setup({ float: floatOf('phao_co_lau') }))).toBeGreaterThan(signalScale(loc, setup()))
  })
})

describe('nước, dây, cần', () => {
  it('nước lạnh làm rô phi gần như không ăn, diếc vẫn ăn', () => {
    expect(tempFactor(speciesOf('ro_phi_den'), 16)).toBeLessThan(0.5)
    expect(tempFactor(speciesOf('diec'), 16)).toBe(1)
  })
  it('dây to làm diếc, trôi ngại mồi', () => {
    const thin = share(setup({ bait: recipe('chep_thom') }))
    const thick = share(setup({ bait: recipe('chep_thom'), line: lineOf('day_25') }))
    // so với cá to không ngại dây (chép): Hồ Đồng Xanh nay toàn cá nhỏ (dưới 3 kg, 2026-12-03), loài nhỏ nào cũng ngại
    // dây to như nhau nên phần của riêng diếc trong cả hồ gần như không đổi; chỉ tỉ lệ diếc / chép mới giảm rõ
    expect(thick.frac('diec') / thick.frac('chep')).toBeLessThan(thin.frac('diec') / thin.frac('chep'))
  })
  it('cần và dây khoẻ giữ được trắm cỏ lớn mà đồ khởi đầu thì đứt', () => {
    const tram = speciesOf('tram_co')
    const weak = advanceFight(initFight(tram, 9000, 8, 5, 1), 20_000, true)
    const strong = rodOf('can_cung_54').strength * lineOf('day_25').strength
    const ok = advanceFight(initFight(tram, 9000, 8, 5, strong), 20_000, true)
    expect(outcomeOf(weak)).toBe('broke')
    expect(outcomeOf(ok)).not.toBe('broke')
  })
  it('đồ khởi đầu có trong danh sách', () => {
    expect(GEAR.rods[0]!.priceXu).toBe(0)
  })
})

describe('khẩu vị đổi theo nhiệt độ nước', () => {
  const ro = speciesOf('ro_phi_den')
  const { neutralC, fullAtC, warm } = BAIT.tempShift

  it('ở mức trung tính khẩu vị đúng như prefs gốc', () => {
    expect(effectivePrefs(ro, neutralC)).toEqual(ro.prefs)
    expect(warmth(neutralC)).toBe(0)
  })
  it('nước ấm: tanh, chua, tơi hơn, bớt ngọt; nước mát ngược lại; lệch quá fullAtC thì không lệch thêm', () => {
    const hot = effectivePrefs(ro, neutralC + fullAtC)
    const cool = effectivePrefs(ro, neutralC - fullAtC)
    for (const a of AXES) {
      expect(hot[a], a).toBeCloseTo(Math.min(1, Math.max(0, ro.prefs[a] + warm[a])))
      expect(cool[a], a).toBeCloseTo(Math.min(1, Math.max(0, ro.prefs[a] - warm[a])))
    }
    expect(hot.fishy).toBeGreaterThan(ro.prefs.fishy)
    expect(hot.sour).toBeGreaterThan(ro.prefs.sour)
    expect(cool.sweet).toBeGreaterThan(ro.prefs.sweet)
    expect(cool.loose).toBeLessThan(ro.prefs.loose)
    expect(effectivePrefs(ro, neutralC + 3 * fullAtC)).toEqual(hot)
    // nửa đường thì lệch nửa
    expect(effectivePrefs(ro, neutralC + fullAtC / 2).fishy).toBeCloseTo(ro.prefs.fishy + warm.fishy / 2)
  })
  it('kẹp trong 0..1 và nhân theo độ nhạy của loài', () => {
    for (const s of SPECIES)
      for (const T of [10, 20, 26, 32, 40]) {
        const p = effectivePrefs(s, T)
        for (const a of AXES) {
          expect(p[a]).toBeGreaterThanOrEqual(0)
          expect(p[a]).toBeLessThanOrEqual(1)
        }
      }
    expect(effectivePrefs({ ...ro, tempSensitivity: 0 }, 33)).toEqual(ro.prefs)
    const half = effectivePrefs({ ...ro, tempSensitivity: 0.5 }, neutralC + fullAtC)
    expect(half.sweet).toBeCloseTo(ro.prefs.sweet + warm.sweet / 2)
    // mè (ăn lọc) và cá dữ ít đổi khẩu vị hơn rô phi
    expect(speciesOf('lang').tempSensitivity).toBeLessThan(ro.tempSensitivity)
  })
  it('baitMatch dùng khẩu vị đã đổi theo nhiệt độ', () => {
    const exact = effectivePrefs(ro, 31)
    expect(baitMatch(ro, exact, 31)).toBeCloseTo(1)
    expect(baitMatch(ro, exact, 21)).toBeLessThan(0.75)
  })
})

/**
 * Số cá mỗi giờ (ước tính, tất định): thời gian chờ trung bình từ planSpeciesBite + 40 s mỗi con cho rỉa, kéo, móc mồi.
 * Ổ mồi đậm 0,5, đồ nghề khởi đầu, đã dò đáy, giờ 6–16 h.
 */
const HANDLE_S = 40
function perHour(locId: string, bait: Axes, waterTempC: number, species: readonly Species[] = SPECIES, n = 300) {
  const l = locationOf(locId)
  const rng = createRng(7)
  const s = setup({ bait, depthCm: l.bottomDepthCm, waterTempC, chum: 0.5 })
  const hours = [6, 8, 10, 12, 14, 16]
  let waitS = 0
  const count: Record<string, number> = {}
  for (const hour of hours)
    for (let i = 0; i < n; i++) {
      const p = planSpeciesBite(rng, l, species, { castAt: 0, settledAt: 0, hour, setup: s })
      waitS += p.nibbleStart / 1000
      count[p.speciesId] = (count[p.speciesId] ?? 0) + 1
    }
  const casts = n * hours.length
  const all = 3600 / (waitS / casts + HANDLE_S)
  return { all, of: (id: string) => (all * (count[id] ?? 0)) / casts }
}

describe('cân bằng khẩu vị theo nhiệt độ', () => {
  // bài cho rô phi ngày nóng (tanh, chua) và ngày mát (thêm sữa ngô, kéo sợi cho mịn)
  const warmMix = mixAxes({ bot_tom: 3, tinh_chua: 1, bot_keo: 1, bot_ra: 1, ngo_u_chua: 1 })
  const coolMix = mixAxes({ bot_tom: 3, bot_sua_ngo: 1, bot_keo: 3, bot_ra: 1, ngo_u_chua: 2 })

  it('Hồ Đồng Xanh: trộn đúng bài theo nhiệt độ câu được rô phi gấp ít nhất 1,5 lần bài sai', () => {
    const hot = 31
    const cool = 21
    const rHot = perHour('ho_dong_xanh', warmMix, hot).of('ro_phi_den') / perHour('ho_dong_xanh', coolMix, hot).of('ro_phi_den')
    const rCool = perHour('ho_dong_xanh', coolMix, cool).of('ro_phi_den') / perHour('ho_dong_xanh', warmMix, cool).of('ro_phi_den')
    expect(rHot).toBeGreaterThan(1.5)
    expect(rCool).toBeGreaterThan(1.5)
    // trước khi có luật này hai bài gần như ngang nhau
    const flat = SPECIES.map((s) => ({ ...s, tempSensitivity: 0 }))
    const flatHot = perHour('ho_dong_xanh', warmMix, hot, flat).of('ro_phi_den') / perHour('ho_dong_xanh', coolMix, hot, flat).of('ro_phi_den')
    expect(flatHot).toBeLessThan(1.25)
  })

  it('bài gợi ý cho loài chính: trung bình số cá mỗi giờ qua 20–32 °C lệch không quá 10 % so với khi khẩu vị cố định', () => {
    const flat = SPECIES.map((s) => ({ ...s, tempSensitivity: 0 }))
    const temps = [20, 22, 24, 26, 28, 30, 32]
    const cases = [
      ['ho_dong_xanh', 'ro_phi'],
      ['ho_dong_xanh', 'chep_thom'],
      ['ben_song_lang', 'cam_thom'],
      ['ho_nui_may', 'tram_chua'],
      ['ho_nui_may', 'me_trang_toi'],
    ] as const
    for (const [l, r] of cases) {
      const avg = (sp: readonly Species[]) => temps.reduce((a, T) => a + perHour(l, recipe(r), T, sp).all, 0) / temps.length
      const ratio = avg(SPECIES) / avg(flat)
      expect(ratio, `${l} / ${r}`).toBeGreaterThan(0.9)
      expect(ratio, `${l} / ${r}`).toBeLessThan(1.1)
    }
  })
})
