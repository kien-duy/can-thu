import { describe, expect, it } from 'vitest'
import { BAIT, ingredientOf, LOCATIONS, locationOf, SPECIES, speciesOf } from '../content'
import { seatOf } from '../sim/seat'
import { baitMatch, mixAxes } from '../sim/setup'
import { newPlayer, topUpAndMix } from './player'
import {
  lakeTemplates,
  mainMixSpecies,
  mixTargets,
  shortfallOf,
  shortfallXu,
  TEMPLATE_CAP,
  TEMPLATE_GROUP_SLACK,
  TEMPLATE_MAX_SCOOPS,
  TEMPLATE_MIN_SCOOPS,
  templateMix,
} from './recipes'

describe('bài mẫu (templateMix): sát 80 % mà không vượt', () => {
  const temps = Array.from({ length: 21 }, (_, i) => 15 + i).concat([17.4, 23.8, 28.6, 31.2])
  const common = SPECIES.filter((s) => s.rarity === 'common')
  const bowlIds = new Set(BAIT.ingredients.map((i) => i.id))

  it('trần là 80 %', () => {
    expect(TEMPLATE_CAP).toBe(0.8)
  })

  it('không loài nào, nhiệt độ nào (15–35 °C) vượt 80 %; độ hợp đúng bằng baitMatch của chậu đó', () => {
    for (const s of SPECIES) {
      for (const w of temps) {
        const m = templateMix(s, w)!
        expect(m.match, `${s.id} ${w} °C`).toBeLessThanOrEqual(TEMPLATE_CAP)
        expect(m.match).toBe(baitMatch(s, mixAxes(m.scoops), w))
      }
    }
  }, 60_000) // duyệt 91 nghìn tổ hợp cho mọi loài, mọi nhiệt độ: CI có lúc quá 5 s

  it('loài thường gặp: ít nhất 75 %', () => {
    for (const s of common) for (const w of temps) expect(templateMix(s, w)!.match, `${s.id} ${w} °C`).toBeGreaterThanOrEqual(0.75)
  })

  it('5–9 muỗng, chỉ nguyên liệu trộn chậu (mồi sống móc riêng không có trong bài)', () => {
    for (const s of common) {
      const m = templateMix(s, 27)!
      const total = Object.values(m.scoops).reduce((a, b) => a + b, 0)
      expect(total).toBeGreaterThanOrEqual(TEMPLATE_MIN_SCOOPS)
      expect(total).toBeLessThanOrEqual(TEMPLATE_MAX_SCOOPS)
      for (const [id, n] of Object.entries(m.scoops)) {
        expect(bowlIds.has(id)).toBe(true)
        expect(Number.isInteger(n) && n > 0).toBe(true)
      }
      for (const l of BAIT.liveBaits) expect(m.scoops[l.id]).toBeUndefined()
    }
  })

  it('đổi nhiệt độ nước thì bài đổi theo', () => {
    for (const s of common) {
      const seen = new Set(temps.map((w) => JSON.stringify(templateMix(s, w)!.scoops)))
      expect(seen.size, s.id).toBeGreaterThan(1)
    }
    expect(templateMix(speciesOf('ro_phi_den'), 18)!.scoops).not.toEqual(templateMix(speciesOf('ro_phi_den'), 32)!.scoops)
  })

  it('người tự trộn tay vẫn tìm được bài trên 80 % (cùng 9 muỗng, không trần)', () => {
    for (const s of common) {
      for (const w of [18, 26, 33]) {
        const hand = templateMix(s, w, { cap: 1 })!
        expect(hand.match, `${s.id} ${w} °C`).toBeGreaterThan(0.85)
        expect(hand.match).toBe(baitMatch(s, mixAxes(hand.scoops), w))
      }
    }
  })

  it('tất định: gọi lại ra đúng bài đó', () => {
    const a = templateMix(speciesOf('chep'), 24.3)
    expect(templateMix(speciesOf('chep'), 24.3)).toEqual(a)
  })
})

describe('bài mẫu của hồ đang câu, loài chính', () => {
  const pond = locationOf('ho_dong_xanh')

  it('loài chính: trọng số ở hồ × giờ ăn × độ nghiêng chỗ ngồi; không lấy cá săn mồi, cá hiếm', () => {
    expect(mainMixSpecies(pond, undefined, 12)!.id).toBe('ro_phi_den')
    // chỗ ngồi gần như không có rô phi đen: điêu hồng thành loài chính
    const seat = { ...seatOf(pond, undefined), tilt: { ro_phi_den: 0.1 } }
    expect(mainMixSpecies(pond, seat, 12)!.id).toBe('dieu_hong')
    // giờ ăn: hai loài trọng số gần nhau thì loài đang giờ ăn (×1,8) lên trước
    const two = { ...pond, species: [{ id: 'chep', weight: 1.5 }, { id: 'muong', weight: 1 }] }
    const hour = speciesOf('muong').activeHours.find((h) => !speciesOf('chep').activeHours.includes(h))!
    expect(mainMixSpecies(two, undefined, hour)!.id).toBe('muong')
    expect(mainMixSpecies(two, undefined, 12)!.id).toBe('chep')
    expect(mainMixSpecies({ ...pond, species: [{ id: 'loc', weight: 9 }, { id: 'chep_koi', weight: 9 }] }, undefined, 12)).toBeNull()
    for (const loc of LOCATIONS) {
      for (const s of mixTargets(loc, undefined, 12)) {
        expect(s.rarity).toBe('common')
        expect(s.diet).not.toBe('predator')
      }
    }
  })

  it('mỗi hồ: bài cho loài thường gặp, nhiều cá trước; cá săn mồi gộp một dòng "Ăn mồi sống" ở cuối; không có cá hiếm', () => {
    for (const loc of LOCATIONS) {
      for (const w of [20, 29]) {
        const rows = lakeTemplates(loc, undefined, 12, w)
        const mixes = rows.flatMap((r) => (r.kind === 'mix' ? [r] : []))
        const live = rows.flatMap((r) => (r.kind === 'live' ? [r] : []))
        expect(mixes.length).toBeGreaterThan(0)
        expect(live.length).toBeLessThanOrEqual(1)
        if (live[0]) expect(rows.at(-1)).toBe(live[0])
        const listed = rows.flatMap((r) => (r.kind === 'mix' ? r.fits.map((f) => f.species) : r.species))
        const expected = loc.species.map((x) => speciesOf(x.id)).filter((s) => s.rarity === 'common')
        expect(listed.map((s) => s.id).sort()).toEqual(expected.map((s) => s.id).sort())
        for (const r of mixes) {
          expect(r.fits[0]!.species.id).toBe(r.template.speciesId)
          for (const f of r.fits) {
            expect(f.species.diet).not.toBe('predator')
            expect(f.match).toBeLessThanOrEqual(TEMPLATE_CAP)
            expect(f.match).toBe(baitMatch(f.species, mixAxes(r.template.scoops), w))
            expect(f.match).toBeGreaterThanOrEqual(templateMix(f.species, w)!.match - TEMPLATE_GROUP_SLACK)
          }
        }
        for (const s of live[0]?.species ?? []) expect(s.diet).toBe('predator')
        // dòng đầu là bài của loài chính
        expect(mixes[0]!.template.speciesId).toBe(mainMixSpecies(loc, undefined, 12)!.id)
      }
    }
  })

  it('cá ăn cỏ, ăn lọc (trắm cỏ, mè) có bài trộn như thường', () => {
    const rows = lakeTemplates(locationOf('ho_dam_sen'), undefined, 12, 28)
    const inMix = rows.flatMap((r) => (r.kind === 'mix' ? r.fits.map((f) => f.species.id) : []))
    expect(inMix).toContain('tram_co')
    expect(inMix).toContain('me_hoa')
  })
})

describe('thiếu nguyên liệu: mua bù theo gói rồi trộn', () => {
  it('thiếu mấy muỗng thì mua đủ số gói (làm tròn lên), giá gói ở Cửa hàng', () => {
    const tom = ingredientOf('bot_tom')
    const nen = ingredientOf('bot_nen')
    const s = shortfallOf({ bot_tom: 1, bot_nen: 9 }, { bot_tom: 1 + tom.packScoops + 1, bot_nen: 4 })
    expect(s).toEqual([{ id: 'bot_tom', short: tom.packScoops + 1, packs: 2, xu: 2 * tom.packXu }])
    expect(shortfallXu(s)).toBe(2 * tom.packXu)
    expect(shortfallOf({}, { bot_nen: 3 })).toEqual([{ id: 'bot_nen', short: 3, packs: 1, xu: nen.packXu }])
    expect(shortfallOf({ bot_nen: 3 }, { bot_nen: 3 })).toEqual([])
  })

  it('topUpAndMix trừ đúng tiền gói, kho còn phần dư của gói, chậu mới đúng bài', () => {
    const scoops = templateMix(speciesOf('ro_phi_den'), 28)!.scoops
    const p = { ...newPlayer(), stock: {}, coins: 500 }
    const cost = shortfallXu(shortfallOf({}, scoops))
    const r = topUpAndMix(p, scoops, 'Bài mẫu cho Rô phi đen')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.coins).toBe(500 - cost)
    for (const [id, n] of Object.entries(scoops)) {
      const ing = ingredientOf(id)
      expect(r.state.stock[id]).toBe(Math.ceil(n / ing.packScoops) * ing.packScoops - n)
    }
    expect(r.state.bowl).toMatchObject({ axes: mixAxes(scoops), uses: BAIT.usesPerBowl, label: 'Bài mẫu cho Rô phi đen' })
    // đủ kho thì không tốn xu
    const again = topUpAndMix({ ...p, stock: { ...scoops } }, scoops, 'x')
    expect(again.ok && again.state.coins).toBe(500)
  })

  it('không đủ xu cho cả phần mua bù: không mua gì, không trộn', () => {
    const scoops = templateMix(speciesOf('chep'), 24)!.scoops
    const cost = shortfallXu(shortfallOf({}, scoops))
    const r = topUpAndMix({ ...newPlayer(), stock: {}, coins: cost - 1 }, scoops, 'x')
    expect(r).toEqual({ ok: false, error: `Thiếu 1 xu.` })
  })
})
