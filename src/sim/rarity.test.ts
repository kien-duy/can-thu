import { describe, expect, it } from 'vitest'
import { BAIT, GEAR, hookOf, LOCATIONS, locationOf, type Location, type Rarity, SPECIES, speciesOf } from '../content'
import type { WeatherKind } from '../data/types'
import { biteOdds, hourFactor, planSpeciesBite, sampleWeight } from './bite'
import { catchRarity, huntMet, isTrophy, normalMaxG, tierShares } from './rarity'
import { createRng } from './rng'
import { seatedLocation, seatOf } from './seat'
import { mixAxes, type Setup } from './setup'

/** Một người câu ngồi ở `seatId`, mồi nằm đáy (đã dò đáy, cân khởi đầu), bài mồi `recipe`. */
function scene(locId: string, seatId: string, recipe: string, o: { hook?: string; weather?: WeatherKind; waterTempC?: number; hanging?: boolean } = {}): { loc: Location; setup: Setup } {
  const base = locationOf(locId)
  const loc = seatedLocation(base, seatOf(base, seatId))
  const rig = GEAR.rigs.find((r) => r.id === GEAR.starter.rig)!
  const setup: Setup = {
    bait: mixAxes(BAIT.recipes.find((r) => r.id === recipe)!.scoops),
    rig,
    float: GEAR.floats[0]!,
    line: GEAR.lines[0]!,
    depthCm: loc.bottomDepthCm + rig.bottomOffsetCm - (o.hanging ? 40 : 0),
    waterTempC: o.waterTempC ?? 26,
    strength: 1,
    castBonusM: 0,
    hook: hookOf(o.hook ?? GEAR.starter.hook),
    seatId,
    weather: o.weather ?? 'sunny',
  }
  return { loc, setup }
}

/** Đo bằng sim: quăng `n` lần qua planSpeciesBite, đếm tỉ lệ lượt loài `id` cắn (hoặc con khủng nếu trophy). */
function measure(locId: string, seatId: string, recipe: string, hour: number, id: string, o: Parameters<typeof scene>[3] & { trophy?: boolean } = {}, n = 60_000): number {
  const { loc, setup } = scene(locId, seatId, recipe, o)
  let hits = 0
  for (let i = 0; i < n; i++) {
    const p = planSpeciesBite(createRng(i * 2654435761 + 12345), loc, SPECIES, { castAt: 0, settledAt: 0, hour, setup })
    if (p.speciesId === id && (!o.trophy || isTrophy(speciesOf(id), p.weightG))) hits++
  }
  return hits / n
}

const pct = (x: number) => `${(x * 100).toFixed(3)} %`

describe('độ hiếm: tỉ lệ cơ bản theo bậc', () => {
  const TARGET: Record<Exclude<Rarity, 'common'>, [number, number]> = {
    rare: [0.007, 0.013],
    very_rare: [0.0007, 0.0013],
    legendary: [0, 0.0001],
  }
  for (const loc of LOCATIONS) {
    it(`${loc.id}: mỗi loài hiếm ~1 %, rất hiếm ~0,1 %, huyền thoại ≤ 0,01 % (trung bình 24 giờ, đồ trung tính)`, () => {
      const rows: string[] = []
      for (const ls of loc.species) {
        const s = speciesOf(ls.id)
        if (s.rarity === 'common') continue
        const share = speciesShare(loc, ls.id)
        rows.push(`${s.id} (${s.rarity}) ${pct(share)}`)
        const [lo, hi] = TARGET[s.rarity]
        expect(share, s.id).toBeGreaterThanOrEqual(lo)
        expect(share, s.id).toBeLessThanOrEqual(hi)
      }
      console.log(`[độ hiếm] ${loc.id}: ${rows.join(', ')}`)
    })
  }

  it('đo bằng sim (planSpeciesBite, không đồ, giờ rải đều): tổng bậc hiếm khớp tierShares', () => {
    for (const loc of LOCATIONS) {
      const n = 48_000
      const count: Record<Rarity, number> = { common: 0, rare: 0, very_rare: 0, legendary: 0 }
      for (let i = 0; i < n; i++) {
        const p = planSpeciesBite(createRng(i * 7919 + 3), loc, SPECIES, { castAt: 0, settledAt: 0, hour: i % 24 })
        count[speciesOf(p.speciesId).rarity]++
      }
      const exact = tierShares(loc, SPECIES, hourFactor)
      console.log(`[độ hiếm, sim] ${loc.id}: hiếm ${pct(count.rare / n)} (tính ${pct(exact.rare)}), rất hiếm ${pct(count.very_rare / n)} (tính ${pct(exact.very_rare)}), huyền thoại ${pct(count.legendary / n)} (tính ${pct(exact.legendary)})`)
      expect(Math.abs(count.rare / n - exact.rare)).toBeLessThan(0.003)
      expect(count.very_rare / n).toBeLessThan(0.005)
      expect(exact.legendary).toBeLessThanOrEqual(0.0002)
    }
  })
})

function speciesShare(loc: Location, id: string): number {
  let sum = 0
  for (let h = 0; h < 24; h++) {
    const ws = loc.species.map((ls) => ls.weight * hourFactor(speciesOf(ls.id), h))
    const total = ws.reduce((a, b) => a + b, 0)
    sum += ws[loc.species.findIndex((x) => x.id === id)]! / total
  }
  return sum / 24
}

/**
 * Cá huyền thoại: đủ điều kiện thì người kiên trì gặp được (0,2–0,5 % số lượt), thiếu một điều kiện là gần như không.
 * Mỗi dòng: chỗ, bài mồi, giờ, thời tiết, lưỡi đúng như gợi ý trong Sổ tay; rồi lần lượt sai một điều kiện.
 */
const HUNTS = [
  { id: 'ro_phi_bach_tang', loc: 'ho_dong_xanh', seat: 'bai_lau', wrongSeat: 'bo_dap', recipe: 'ro_phi', wrongRecipe: 'chep_thom', hour: 6, wrongHour: 12, o: { weather: 'sunny' as const, waterTempC: 27 }, wrongWeather: 'rain' as const },
  { id: 'anh_vu', loc: 'ben_song_lang', seat: 'cua_lach', wrongSeat: 'cau_tre', recipe: 'cam_thom', wrongRecipe: 'giun', hour: 6, wrongHour: 14, o: { weather: 'rain' as const, waterTempC: 24, hook: 'luoi_5' }, wrongWeather: 'sunny' as const },
  { id: 'chien', loc: 'ben_song_lang', seat: 'vuc_xoay', wrongSeat: 'cau_tre', recipe: 'giun', wrongRecipe: 'cam_thom', hour: 23, wrongHour: 9, o: { waterTempC: 26, hook: 'luoi_8' } },
  { id: 'tam', loc: 'ho_nui_may', seat: 'suoi_do', wrongSeat: 'mom_da', recipe: 'oc', wrongRecipe: 'tram_chua', hour: 5, wrongHour: 15, o: { waterTempC: 24, hook: 'luoi_8' } },
]

describe('cá huyền thoại săn được', () => {
  for (const h of HUNTS) {
    it(`${h.id}: đủ điều kiện 0,2–0,5 % số lượt, thiếu một điều kiện ≤ 0,01 %`, () => {
      const odds = (seat: string, recipe: string, hour: number, o: Parameters<typeof scene>[3]) => {
        const { loc, setup } = scene(h.loc, seat, recipe, o)
        return biteOdds(loc, SPECIES, hour, setup).get(h.id)!
      }
      const met = odds(h.seat, h.recipe, h.hour, h.o)
      const sim = measure(h.loc, h.seat, h.recipe, h.hour, h.id, h.o)
      const missing: [string, number][] = [
        ['sai chỗ', odds(h.wrongSeat, h.recipe, h.hour, h.o)],
        ['sai mồi', odds(h.seat, h.wrongRecipe, h.hour, h.o)],
        ['sai giờ', odds(h.seat, h.recipe, h.wrongHour, h.o)],
        ['treo lửng', odds(h.seat, h.recipe, h.hour, { ...h.o, hanging: true })],
        ...(h.wrongWeather ? [['sai trời', odds(h.seat, h.recipe, h.hour, { ...h.o, weather: h.wrongWeather })] as [string, number]] : []),
      ]
      console.log(`[huyền thoại] ${h.id}: đủ điều kiện ${pct(met)} (sim ${pct(sim)}); ${missing.map(([k, v]) => `${k} ${pct(v)}`).join(', ')}`)
      expect(met).toBeGreaterThanOrEqual(0.002)
      expect(met).toBeLessThanOrEqual(0.005)
      expect(Math.abs(sim - met)).toBeLessThan(0.0015)
      for (const [k, v] of missing) expect(v, k).toBeLessThanOrEqual(0.0001)
    })
  }

  it('trắm đen khủng (≥ 20 kg): hiếm như huyền thoại khi thiếu điều kiện, săn được khi đủ', () => {
    const td = speciesOf('tram_den')
    const t = td.trophy!
    const at = (seat: string, recipe: string, hour: number) => {
      const { loc, setup } = scene('ho_nui_may', seat, recipe, { hook: 'luoi_8', waterTempC: 27 })
      const p = biteOdds(loc, SPECIES, hour, setup).get('tram_den')!
      return p * (huntMet(t.hunt, hour, loc, td, setup) ? t.huntChance : t.chance)
    }
    const met = at('mom_da', 'oc', 19)
    const sim = measure('ho_nui_may', 'mom_da', 'oc', 19, 'tram_den', { hook: 'luoi_8', waterTempC: 27, trophy: true })
    const wrongSeat = at('suoi_do', 'oc', 19)
    const wrongHour = at('mom_da', 'oc', 12)
    // trung bình cả ngày ở chỗ mặc định với mồi thường dùng ở hồ núi (ngô chua)
    let neutral = 0
    for (let h = 0; h < 24; h++) neutral += at('mom_da', 'tram_chua', h) / 24
    console.log(`[huyền thoại] trắm đen khủng: đủ điều kiện ${pct(met)} (sim ${pct(sim)}); sai chỗ ${pct(wrongSeat)}, sai giờ ${pct(wrongHour)}, cả ngày mồi ngô chua ${pct(neutral)}`)
    expect(met).toBeGreaterThanOrEqual(0.002)
    expect(met).toBeLessThanOrEqual(0.005)
    expect(Math.abs(sim - met)).toBeLessThan(0.0015)
    expect(wrongSeat).toBeLessThanOrEqual(0.0001)
    expect(wrongHour).toBeLessThanOrEqual(0.0001)
    expect(neutral).toBeLessThanOrEqual(0.0001)
  })

  it('cỡ thường của trắm đen luôn dưới 20 kg; con khủng nằm trong cân của loài và là huyền thoại', () => {
    const td = speciesOf('tram_den')
    const rng = createRng(9)
    for (let i = 0; i < 5000; i++) expect(sampleWeight(rng, td)).toBeLessThan(td.trophy!.minG)
    expect(normalMaxG(td)).toBe(td.trophy!.minG - 1)
    expect(catchRarity(td, 25_000)).toBe('legendary')
    expect(catchRarity(td, 8_000)).toBe('common')
    const { loc, setup } = scene('ho_nui_may', 'mom_da', 'oc', { hook: 'luoi_8', waterTempC: 27 })
    for (let i = 0; i < 40_000; i++) {
      const p = planSpeciesBite(createRng(i), loc, SPECIES, { castAt: 0, settledAt: 0, hour: 19, setup })
      if (p.speciesId === 'tram_den') expect(p.weightG).toBeLessThanOrEqual(td.weightG[1])
    }
  })

  it('không có setup (không biết chỗ ngồi, mồi) thì điều kiện săn không bao giờ đủ', () => {
    for (const s of SPECIES) if (s.hunt) for (let h = 0; h < 24; h++) expect(huntMet(s.hunt, h, locationOf('ho_dong_xanh'), s, undefined)).toBe(false)
  })
})

describe('nội dung cá hiếm', () => {
  it('mỗi loài hiếm trở lên chỉ ở một hồ; huyền thoại đều có điều kiện săn và gợi ý hai thứ tiếng', () => {
    for (const s of SPECIES) {
      if (s.rarity === 'common') continue
      expect(LOCATIONS.filter((l) => l.species.some((x) => x.id === s.id)).length, s.id).toBe(1)
      if (s.rarity === 'legendary') {
        expect(s.hunt, s.id).toBeDefined()
        expect(s.hunt!.hint.length).toBeGreaterThan(10)
        expect(s.hunt!.en.hint.length).toBeGreaterThan(10)
      }
    }
  })

  it('chỉ cá anh vũ và cá chiên (Sách Đỏ) là bắt buộc thả', () => {
    expect(SPECIES.filter((s) => s.mustRelease).map((s) => s.id).sort()).toEqual(['anh_vu', 'chien'])
  })

  it('chỗ ngồi mặc định (đầu danh sách) không lệch loài nào: số đo kinh tế cũ vẫn đúng ở đó', () => {
    for (const l of LOCATIONS) expect(l.seats![0]!.tilt).toEqual({})
  })
})
