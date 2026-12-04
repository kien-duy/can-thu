import { describe, expect, it } from 'vitest'
import { GEAR, locationOf, SPECIES, speciesOf } from '../content'
import { newPlayer, setupFor, soundBottom } from '../game/player'
import { planSpeciesBite, sampleWeight, weightRange } from './bite'
import { normalMaxG } from './rarity'
import { createRng } from './rng'
import { seatedLocation, seatsOf } from './seat'

/** Rút nhiều lượt cá cắn ở mọi chỗ ngồi, mọi giờ, vài bộ đồ khác nhau (mồi, lửng, lưỡi, cần). */
function bites(locId: string, perSeat = 3000) {
  const loc = locationOf(locId)
  const out: { speciesId: string; weightG: number }[] = []
  const p0 = newPlayer()
  const kits = [
    p0,
    { ...p0, equipped: { ...p0.equipped, rig: 'lung_10', hook: 'luoi_8', rod: 'can_san_khung' } },
    { ...p0, equipped: { ...p0.equipped, rig: 'hai_luoi_nam', hook: 'luoi_1', rod: 'canh_tre' } },
  ]
  for (const seat of seatsOf(loc)) {
    const here = seatedLocation(loc, seat)
    kits.forEach((kit, k) => {
      const p = soundBottom(kit, here)
      for (let i = 0; i < perSeat / kits.length; i++) {
        const b = planSpeciesBite(createRng(i * 7919 + k * 31 + 1), here, SPECIES, { castAt: 0, settledAt: 0, hour: i % 24, setup: setupFor(p, here, 22 + (i % 10)) })
        out.push({ speciesId: b.speciesId, weightG: b.weightG })
      }
    })
  }
  return out
}

const share = (xs: { weightG: number }[], f: (g: number) => boolean) => xs.filter((x) => f(x.weightG)).length / xs.length

describe('hồ chia theo cỡ cá (khoảng cân riêng của hồ)', () => {
  it('Hồ Đồng Xanh (hồ cá nhỏ): không bao giờ ra cá trên 3 kg, ở mọi chỗ ngồi, mọi giờ, mọi bộ đồ', () => {
    const xs = bites('ho_dong_xanh')
    expect(Math.max(...xs.map((x) => x.weightG))).toBeLessThanOrEqual(3000)
    expect(xs.some((x) => x.speciesId === 'tram_co' || x.speciesId === 'me_hoa')).toBe(false)
  })

  it('Hồ Đầm Sen: cá 3–15 kg', () => {
    const xs = bites('ho_dam_sen')
    expect(Math.min(...xs.map((x) => x.weightG))).toBeGreaterThanOrEqual(3000)
    expect(Math.max(...xs.map((x) => x.weightG))).toBeLessThanOrEqual(15_000)
    // không dồn hết vào sàn: phần lớn 4–10 kg
    expect(share(xs, (g) => g >= 4000 && g <= 10_000)).toBeGreaterThan(0.5)
  })

  it('Hồ Vực Rồng: cá từ 15 kg; trắm đen cỡ thường dưới 20 kg, con khủng (từ 20 kg) vẫn ra được nhưng hiếm', () => {
    const xs = bites('ho_vuc_rong')
    expect(Math.min(...xs.map((x) => x.weightG))).toBeGreaterThanOrEqual(15_000)
    expect(Math.max(...xs.map((x) => x.weightG))).toBeLessThanOrEqual(45_000) // hồng vỹ tới 45 kg
    expect(share(xs, (g) => g >= 20_000)).toBeGreaterThan(0.15)
    const den = xs.filter((x) => x.speciesId === 'tram_den')
    expect(share(den, (g) => g >= 20_000)).toBeLessThan(0.01)
  })

  it('Bến sông làng ("gacha"): phần lớn cá nhỏ, thỉnh thoảng cá vừa, hiếm khi cá rất to', () => {
    const xs = bites('ben_song_lang', 6000)
    expect(share(xs, (g) => g < 1000)).toBeGreaterThan(0.75)
    const mid = share(xs, (g) => g >= 3000 && g <= 15_000)
    expect(mid).toBeGreaterThan(0.01)
    expect(mid).toBeLessThan(0.1)
    expect(share(xs, (g) => g > 15_000)).toBeLessThan(0.005)
    expect(Math.max(...xs.map((x) => x.weightG))).toBeGreaterThan(10_000)
  })

  it('Hồ núi Mây giữ nguyên cỡ cá như trước khi nâng cân tối đa của loài (chép 6 kg, trắm cỏ 10 kg, mè hoa 12 kg, lăng 8 kg)', () => {
    const loc = locationOf('ho_nui_may')
    const old: Record<string, number> = { chep: 6000, tram_co: 10_000, me_hoa: 12_000, lang: 8000 }
    for (const e of loc.species) {
      const s = speciesOf(e.id)
      if (!(e.id in old)) {
        expect(e.weightG, e.id).toBeUndefined()
        continue
      }
      expect(e.weightG).toEqual([s.weightG[0], old[e.id]])
      // rút như loài cũ (khoảng của loài = khoảng cũ): cùng số
      const before = { ...s, weightG: [s.weightG[0], old[e.id]!] as [number, number] }
      for (let i = 0; i < 200; i++) expect(sampleWeight(createRng(i), s, e)).toBe(sampleWeight(createRng(i), before))
    }
  })

  it('khoảng cân của hồ: cỡ thường kẹp vào khoảng; loài nhỏ hơn sàn của hồ lấy 1/4 khoảng; chặn dưới hạng khủng', () => {
    const tc = speciesOf('tram_co')
    expect(weightRange(tc)).toEqual({ min: 800, typical: 2500, max: 40_000 })
    expect(weightRange(tc, { weightG: [3000, 15_000] })).toEqual({ min: 3000, typical: 6000, max: 15_000 })
    expect(weightRange(tc, { weightG: [3000, 15_000], typicalG: 5000 }).typical).toBe(5000)
    const den = speciesOf('tram_den')
    expect(weightRange(den, { weightG: [15_000, 35_000] }).max).toBe(normalMaxG(den))
  })

  it('đồ khởi đầu ở mọi hồ vẫn rút được cá (không hồ nào rỗng)', () => {
    expect(GEAR.rods.length).toBe(10)
    for (const id of ['ho_dam_sen', 'ho_vuc_rong', 'song_amazon']) expect(bites(id, 300).length).toBeGreaterThan(0)
  })
})
