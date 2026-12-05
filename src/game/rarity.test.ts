import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, QUESTS, SPECIES, SpeciesSchema, speciesOf } from '../content'
import type { HandbookEntry } from '../data/types'
import { evaluate } from './achievements'
import { dailyQuests } from './quests'
import { mustRelease, newPlayer, RED_BOOK_RELEASE_XP, releaseXp, salePrice, sell } from './player'

const entry = (speciesId: string, recordWeightG = 1000): HandbookEntry => ({ speciesId, totalCaught: 1, recordWeightG, firstCaughtAt: 1, lastCaughtAt: 1, locations: ['ho_dong_xanh'], favouriteHour: 6 })

describe('cá Sách Đỏ (mustRelease) không bao giờ bán được', () => {
  const red = SPECIES.filter((s) => s.mustRelease)

  it('giá bán luôn 0, mọi cân nặng, mọi hệ số chợ', () => {
    expect(red.length).toBeGreaterThan(0)
    for (const s of red) for (const g of [s.weightG[0], s.typicalG, s.weightG[1]]) for (const f of [1, 0.85, 0.4]) expect(salePrice(s.id, g, f), s.id).toBe(0)
    expect(mustRelease('anh_vu')).toBe(true)
    expect(mustRelease('ro_phi_den')).toBe(false)
  })

  it('bán cả rọng có lẫn cá Sách Đỏ: chỉ tính tiền cá thường', () => {
    const keepnet = [
      { speciesId: 'ro_phi_den', weightG: 1000 },
      { speciesId: 'chien', weightG: 25_000 },
      { speciesId: 'anh_vu', weightG: 2_000 },
    ]
    const r = sell(newPlayer(), keepnet)
    expect(r.earned).toBe(salePrice('ro_phi_den', 1000))
    expect(r.state.coins).toBe(newPlayer().coins + r.earned)
  })

  it('thả cá Sách Đỏ được thưởng kinh nghiệm lớn', () => {
    // thả thường: round(900 / 250) = 4, nhân 2 vì Sách Đỏ tính là hiếm; cộng thưởng Sách Đỏ
    expect(releaseXp([{ speciesId: 'anh_vu', weightG: 900 }], 'ben_song_lang')).toBe(8 + RED_BOOK_RELEASE_XP)
    expect(releaseXp([{ speciesId: 'ro_phi_den', weightG: 600 }], 'ho_dong_xanh')).toBe(2)
  })

  it('cá hiếm khác vẫn bán được, giá cao hơn cá thường cùng hồ', () => {
    expect(salePrice('tam', 14_000, 0.4)).toBeGreaterThan(0)
    expect(speciesOf('chep_koi').priceXuPerKg).toBeGreaterThan(speciesOf('chep').priceXuPerKg)
  })
})

describe('thành tích cá hiếm', () => {
  const ach = (id: string) => ACHIEVEMENTS.find((a) => a.id === id)!

  it('có thành tích cho con hiếm đầu, con rất hiếm đầu và từng huyền thoại (cả trắm đen khủng)', () => {
    expect(ach('ca_hiem_dau').tiers[0]!.n).toBe(1)
    expect(ach('ca_rat_hiem_dau').tiers[0]!.n).toBe(1)
    for (const s of SPECIES.filter((x) => x.rarity === 'legendary')) expect(ACHIEVEMENTS.some((a) => a.metric === 'species_catches' && a.param === s.id), s.id).toBe(true)
    expect(ACHIEVEMENTS.some((a) => a.metric === 'species_record' && a.param === 'tram_den' && a.tiers[0]!.n === speciesOf('tram_den').trophy!.minG)).toBe(true)
  })

  it('câu con hiếm đầu tiên mở "Của hiếm"; cá thường thì không (lóc, trê thành cá thường từ 2026-12-03)', () => {
    const p = newPlayer()
    expect(evaluate(p, { handbook: [entry('ro_phi_den')], sightings: [] }).unlocked.map((u) => u.achievement.id)).not.toContain('ca_hiem_dau')
    expect(evaluate(p, { handbook: [entry('loc'), entry('tre')], sightings: [] }).unlocked.map((u) => u.achievement.id)).not.toContain('ca_hiem_dau')
    const r = evaluate(p, { handbook: [entry('hoi_van')], sightings: [] })
    expect(r.unlocked.map((u) => u.achievement.id)).toContain('ca_hiem_dau')
    expect(r.unlocked.map((u) => u.achievement.id)).not.toContain('ca_rat_hiem_dau')
  })

  it('con rất hiếm đầu tiên, huyền thoại, và đủ mọi loài hiếm thì có danh hiệu', () => {
    const rare = SPECIES.filter((s) => s.rarity === 'rare').map((s) => s.id)
    // hồng vỹ thành cá thường ở Hồ Vực Rồng khi gộp nhánh hồ mới (2026-12-03): còn hai loài hiếm; Sông Amazon
    // (2026-12-04) thêm hai: cá ma cà rồng và cá đuối nước ngọt; 2026-12-05 thêm cá trê vàng dourada
    expect(rare.sort()).toEqual(['chinh_hoa', 'dourada', 'duoi_motoro', 'hoi_van', 'ma_ca_rong'])
    // bậc vàng đòi đúng bằng số loài hiếm: thiếu một loài thì chưa có danh hiệu
    const almost = evaluate(newPlayer(), { handbook: rare.slice(1).map((id) => entry(id)), sightings: [] })
    expect(almost.unlocked.filter((u) => u.achievement.id === 'ca_hiem_dau')).toHaveLength(2)
    const r = evaluate(newPlayer(), { handbook: [...rare, 'loc', 'tre', 'bong', 'anh_vu'].map((id) => entry(id)), sightings: [] })
    const ids = r.unlocked.map((u) => u.achievement.id)
    expect(ids).toContain('ca_rat_hiem_dau')
    expect(ids).toContain('huyen_thoai_anh_vu')
    expect(r.unlocked.filter((u) => u.achievement.id === 'ca_hiem_dau')).toHaveLength(3)
    expect(r.unlocked.find((u) => u.achievement.id === 'ca_hiem_dau' && u.tier === 3)?.title?.id).toBe('san_ca_hiem')
  })

  it('trắm đen khủng: kỷ lục trắm đen từ 20 kg mới mở, 19,9 kg thì chưa', () => {
    const at = (g: number) => evaluate(newPlayer(), { handbook: [entry('tram_den', g)], sightings: [] }).unlocked.map((u) => u.achievement.id)
    expect(at(19_999)).not.toContain('huyen_thoai_tram_den')
    expect(at(20_000)).toContain('huyen_thoai_tram_den')
  })
})

describe('nhiệm vụ ngày không đòi cá hiếm', () => {
  it('mẫu nhiệm vụ chỉ trỏ tới loài thường, và bộ nhiệm vụ cả năm không có loài hiếm', () => {
    for (const q of QUESTS.templates) if (q.species) expect(speciesOf(q.species).rarity, q.id).toBe('common')
    for (let d = 1; d <= 365; d++) {
      const date = new Date(Date.UTC(2026, 0, d)).toISOString().slice(0, 10)
      for (const q of dailyQuests(date, 10)) if (q.species) expect(speciesOf(q.species).rarity).toBe('common')
    }
  })
})

describe('schema loài: độ hiếm, điều kiện săn, hạng cỡ khủng', () => {
  const base = SPECIES.find((s) => s.id === 'ro_phi_bach_tang')!

  it('loài không ghi độ hiếm là thường; mustRelease là boolean tuỳ chọn', () => {
    const { rarity: _r, ...noRarity } = speciesOf('chep')
    void _r
    expect(SpeciesSchema.parse(noRarity).rarity).toBe('common')
    expect(SpeciesSchema.safeParse({ ...base, mustRelease: 'yes' }).success).toBe(false)
  })

  it('điều kiện săn chỉ dành cho huyền thoại, phải có gợi ý hai thứ tiếng', () => {
    expect(SpeciesSchema.safeParse(base).success).toBe(true)
    expect(SpeciesSchema.safeParse({ ...base, rarity: 'rare' }).success).toBe(false)
    expect(SpeciesSchema.safeParse({ ...base, hunt: { ...base.hunt!, en: {} } }).success).toBe(false)
    expect(SpeciesSchema.safeParse({ ...base, hunt: { ...base.hunt!, boost: 0.5 } }).success).toBe(false)
  })

  it('hạng cỡ khủng phải nằm giữa cỡ thường gặp và cân tối đa', () => {
    const td = speciesOf('tram_den')
    expect(SpeciesSchema.safeParse(td).success).toBe(true)
    expect(SpeciesSchema.safeParse({ ...td, trophy: { ...td.trophy!, minG: td.weightG[1] + 1 } }).success).toBe(false)
    expect(SpeciesSchema.safeParse({ ...td, trophy: { ...td.trophy!, minG: td.typicalG - 1 } }).success).toBe(false)
    expect(SpeciesSchema.safeParse({ ...td, trophy: { ...td.trophy!, huntChance: td.trophy!.chance / 2 } }).success).toBe(false)
  })
})
