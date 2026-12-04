/**
 * Sông Amazon (chủ dự án chốt 2026-12-04): các cơ chế riêng của nơi này, mỗi cơ chế một hàm thuần, tất định.
 * Piranha rỉa mồi (piranha.ts), cá to đớp cá đang kéo (predation.ts), mắc phải cá sấu (caiman.ts), mưa lũ (world.ts),
 * hệ số của hồ (biteRateMul, legendaryMul, wearMul, leaderWearMul), cần 25–50H cho cá tới 150 kg (rodFit.ts),
 * cá nhảy văng lưỡi (shakeOff).
 */
import { describe, expect, it } from 'vitest'
import { GEAR, LOCATIONS, locationOf, SPECIES, speciesOf } from '../content'
import { newPlayer, setupFor, soundBottom } from '../game/player'
import { planSpeciesBite } from './bite'
import { CAIMAN_TENSION_REEL, newCaiman, rollCaiman } from './caiman'
import { advanceFight, brokenPart, type FightState, initFight, outcomeOf, STEP_MS } from './fight'
import { type GameConfig, type GameState, initialState, reduce } from './game'
import { MAX_STRIP_CHANCE, planStrip, stripChance, strippedBy, stripping } from './piranha'
import { planAmbush } from './predation'
import { createRng } from './rng'
import { rodFit, rodMaxG } from './rodFit'
import { floodWeight, lakeWeightMul } from './setup'
import { fightWear } from './wear'
import { isFloodDay, weatherFor } from './world'

const amazon = locationOf('song_amazon')
const pond = locationOf('ho_dong_xanh')
const piranha = speciesOf('piranha')

describe('Sông Amazon: nội dung', () => {
  it('vé 0 xu mọi độ dài, không người, chỉ có các hệ số riêng ở Amazon', () => {
    expect(amazon.tickets.map((t) => t.priceXu)).toEqual([0, 0, 0])
    expect(amazon.npcs).toEqual([])
    expect(amazon.alertStyle).toBe('wild')
    expect(amazon.rodH).toEqual([25, 50])
    for (const l of LOCATIONS.filter((x) => x.id !== 'song_amazon')) {
      expect(l.piranha, l.id).toBeUndefined()
      expect(l.predation, l.id).toBeUndefined()
      expect(l.flood, l.id).toBeUndefined()
      expect(l.caiman, l.id).toBeUndefined()
      expect(l.wearMul ?? 1, l.id).toBe(1)
    }
  })
})

describe('piranha rỉa mồi', () => {
  const p = amazon.piranha!
  const base = { settledAt: 1000, scale: 1, live: false, hasBait: true, fishAt: Infinity, dissolveAt: 10 * 60_000, amp: 1 }

  it('cơ hội có đàn: mồi sống nhân liveMul, có trần', () => {
    expect(stripChance(p, false)).toBe(p.chance)
    expect(stripChance(p, true)).toBeCloseTo(Math.min(MAX_STRIP_CHANCE, p.chance * p.liveMul))
    expect(stripChance({ ...p, chance: 0.9, liveMul: 3 }, true)).toBe(MAX_STRIP_CHANCE)
  })

  it('tất định; không mồi thì không có đàn; hồ không có piranha thì không có đàn', () => {
    expect(planStrip(createRng(7), amazon, piranha, base)).toEqual(planStrip(createRng(7), amazon, piranha, base))
    for (let i = 0; i < 200; i++) expect(planStrip(createRng(i), amazon, piranha, { ...base, hasBait: false })).toBeUndefined()
    for (let i = 0; i < 200; i++) expect(planStrip(createRng(i), pond, piranha, base)).toBeUndefined()
  })

  it('cá thật chưa tới: đàn rỉa sạch mồi (cleaned); cá thật tới giữa đợt: đàn tản ra lúc cá tới, mồi còn', () => {
    let cleaned = 0
    let n = 0
    for (let i = 0; i < 400; i++) {
      const r = planStrip(createRng(i), amazon, piranha, base)
      if (!r) continue
      n++
      const s = r.strip
      expect(s.cleaned).toBe(true)
      expect(s.end).toBeGreaterThan(s.start)
      expect(stripping(s, s.start)).toBe(true)
      expect(stripping(s, s.end)).toBe(false)
      expect(strippedBy(s, s.end - 1)).toBe(false)
      expect(strippedBy(s, s.end)).toBe(true)
      expect(s.weightG).toBeGreaterThanOrEqual(piranha.weightG[0])
      expect(r.twitches.length).toBeGreaterThan(0)
      cleaned++
      // cá thật tới ngay sau khi đàn tới: đàn tản ra, không rỉa sạch
      const early = planStrip(createRng(i), amazon, piranha, { ...base, fishAt: s.start + 500 })!
      expect(early.strip.cleaned).toBe(false)
      expect(early.strip.end).toBe(s.start + 500)
    }
    expect(n / 400).toBeGreaterThan(p.chance * 0.7)
    expect(n / 400).toBeLessThan(p.chance * 1.3)
    expect(cleaned).toBe(n)
  })

  it('qua planSpeciesBite: lượt bị rỉa sạch thành lượt trống, mồi "rã" đúng lúc đàn rỉa xong', () => {
    const pl = soundBottom({ ...newPlayer(), liveStock: { tom_song: 10 }, hookBait: 'tom_song' }, amazon)
    let stripped = 0
    for (let i = 0; i < 400; i++) {
      const b = planSpeciesBite(createRng(i * 31 + 5), amazon, SPECIES, { castAt: 0, settledAt: 3000, hour: 9, setup: setupFor(pl, amazon, 28) })
      if (b.strip?.cleaned) {
        stripped++
        expect(b.empty).toBe(true)
        expect(b.dissolveAt).toBe(b.strip.end)
      }
    }
    expect(stripped).toBeGreaterThan(40)
  })

  it('hồ khác không rút thêm số nào: lượt cá cắn ở Hồ Đồng Xanh giữ nguyên (không có strip)', () => {
    const pl = soundBottom(newPlayer(), pond)
    for (let i = 0; i < 50; i++) expect(planSpeciesBite(createRng(i), pond, SPECIES, { castAt: 0, settledAt: 3000, hour: 9, setup: setupFor(pl, pond, 27) }).strip).toBeUndefined()
  })

  it('reducer: giật giữa đợt rỉa thì dính piranha (hookable) hoặc hụt; để yên thì "Piranha rỉa sạch mồi"', () => {
    const cfg: GameConfig = { location: amazon, species: SPECIES, seed: 11, timeScale: 1 }
    const pl = soundBottom(newPlayer(), amazon)
    let hooked = 0
    let early = 0
    let strippedResult = 0
    for (let c = 0; c < 300; c++) {
      let s: GameState = reduce(cfg, { ...initialState(0), casts: c }, { type: 'charge', t: 0 })
      s = reduce(cfg, s, { type: 'release', t: 600, hour: 9, setup: setupFor(pl, amazon, 28) })
      const st = s.bite!.strip
      if (!st) continue
      const mid = (st.start + st.end) / 2
      const hit = reduce(cfg, reduce(cfg, s, { type: 'tick', t: mid }), { type: 'strike', t: mid })
      if (hit.phase === 'fighting') {
        hooked++
        expect(hit.fight!.speciesId).toBe('piranha')
        expect(hit.fight!.weightG).toBe(st.weightG)
      } else {
        early++
        expect(hit.result).toEqual({ kind: 'too_early', speciesId: 'piranha' })
      }
      if (st.cleaned) {
        const idle = reduce(cfg, s, { type: 'tick', t: st.end + 10 })
        expect(idle.result).toEqual({ kind: 'stripped' })
        strippedResult++
      }
    }
    expect(hooked).toBeGreaterThan(0)
    expect(early).toBeGreaterThan(hooked)
    expect(strippedResult).toBeGreaterThan(0)
  })
})

describe('cá to đớp cá đang kéo', () => {
  const o = { preyG: 1500, seed: 0, rodStrength: 2.55, lineStrength: 2.8, ratingH: 50 }

  it('chỉ con nhỏ hơn maxPreyG, chỉ hồ có predation; tất định', () => {
    for (let seed = 0; seed < 300; seed++) {
      expect(planAmbush(amazon, SPECIES, { ...o, seed, preyG: amazon.predation!.maxPreyG })).toBeUndefined()
      expect(planAmbush(pond, SPECIES, { ...o, seed })).toBeUndefined()
    }
    expect(planAmbush(amazon, SPECIES, { ...o, seed: 5 })).toEqual(planAmbush(amazon, SPECIES, { ...o, seed: 5 }))
  })

  it('khoảng `chance` số lần; con săn mồi trong danh sách, nặng ít nhất gấp ba con mồi; đúng tỉ lệ nuốt / xé', () => {
    const p = amazon.predation!
    const all = Array.from({ length: 3000 }, (_, seed) => planAmbush(amazon, SPECIES, { ...o, seed })).filter((a) => !!a)
    expect(all.length / 3000).toBeGreaterThan(p.chance * 0.85)
    expect(all.length / 3000).toBeLessThan(p.chance * 1.15)
    for (const a of all) {
      expect(p.predators).toContain(a.speciesId)
      expect(a.weightG).toBeGreaterThanOrEqual(o.preyG * 3)
      expect(a.atMs).toBeGreaterThanOrEqual(p.atSec[0] * 1000)
      expect(a.atMs).toBeLessThanOrEqual(p.atSec[1] * 1000)
    }
    const swallowed = all.filter((a) => a.kind === 'swallowed').length / all.length
    expect(swallowed).toBeGreaterThan(p.swallowShare - 0.06)
    expect(swallowed).toBeLessThan(p.swallowShare + 0.06)
  })

  it("trận kéo: 'robbed' thì cá mất (kết quả 'robbed'); 'swallowed' thì trận kéo chuyển sang con to", () => {
    const pickBy = (kind: 'robbed' | 'swallowed') => {
      for (let seed = 0; seed < 2000; seed++) {
        const a = planAmbush(amazon, SPECIES, { ...o, seed })
        if (a?.kind === kind) return a
      }
      throw new Error(kind)
    }
    const robbed = pickBy('robbed')
    const f0 = initFight(piranha, 1500, 10, 3, 7, 2.55, 2.8, undefined, 0, 0, { ambush: robbed })
    let f = advanceFight(f0, robbed.atMs + 2 * STEP_MS, false)
    expect(outcomeOf(f)).toBe('robbed')
    expect(f.robbed).toEqual({ by: robbed.speciesId, cut: robbed.cut, preyId: 'piranha' })

    const sw = pickBy('swallowed')
    f = advanceFight(initFight(piranha, 1500, 10, 3, 7, 2.55, 2.8, undefined, 0, 0, { ambush: sw }), sw.atMs + 2 * STEP_MS, false)
    expect(f.swallowedFrom).toBe('piranha')
    expect(f.speciesId).toBe(sw.speciesId)
    expect(f.weightG).toBe(sw.weightG)
    expect(f.ambush).toBeUndefined()
  })
})

describe('mắc phải cá sấu', () => {
  const c = amazon.caiman!
  const cfg: GameConfig = { location: amazon, species: SPECIES, seed: 0, timeScale: 1 }

  it('xác suất nhỏ, tất định theo seed; hồ khác không bao giờ', () => {
    let n = 0
    for (let seed = 0; seed < 20_000; seed++) {
      if (rollCaiman(amazon, seed)) n++
      expect(rollCaiman(pond, seed)).toBe(false)
    }
    expect(n / 20_000).toBeGreaterThan(c.chance * 0.8)
    expect(n / 20_000).toBeLessThan(c.chance * 1.2)
    expect(rollCaiman(amazon, 42)).toBe(rollCaiman(amazon, 42))
  })

  const caimanFight = (): FightState => initFight(speciesOf('hoang_de'), 4000, 10, 1, 2.55 * 2.8, 2.55, 2.8, undefined, 0, 0, { caiman: newCaiman(c) })

  it('dây căng cứng, gần như không thu được dây; thả tay thì nó lôi dây đi', () => {
    const held = advanceFight(caimanFight(), 1500, true)
    expect(outcomeOf(held)).toBe('fighting')
    expect(held.tension).toBeGreaterThan(1)
    expect(held.tension).toBeLessThanOrEqual(CAIMAN_TENSION_REEL)
    expect(10 - held.distanceM).toBeLessThan(0.1)
    const slack = advanceFight(caimanFight(), 3000, false)
    expect(slack.tension).toBeGreaterThan(0.85)
    expect(slack.distanceM).toBeGreaterThan(11)
    expect(slack.stamina).toBe(1)
  })

  it('ghì quá holdSec giây: quá tải nặng, phần yếu hơn hỏng (cần 50H yếu hơn dây 6.0: gãy cần)', () => {
    const f = advanceFight(caimanFight(), c.holdSec * 1000 + 200, true)
    expect(outcomeOf(f)).toBe('broke')
    expect(brokenPart(f)).toBe('rod')
    // ghì chưa tới holdSec thì chưa sao
    expect(outcomeOf(advanceFight(caimanFight(), c.holdSec * 1000 - 200, true))).toBe('fighting')
  })

  it('thả tay dragSec giây: hết dây, dây đứt (cần còn)', () => {
    const f = advanceFight(caimanFight(), c.dragSec * 1000 + 200, false)
    expect(outcomeOf(f)).toBe('broke')
    expect(brokenPart(f)).toBe('line')
    expect(outcomeOf(advanceFight(caimanFight(), c.dragSec * 1000 - 200, false))).toBe('fighting')
  })

  /** Quăng và giật dính ở lần quăng đầu tiên mà sim cho ra cá sấu. */
  function hookCaiman(): GameState {
    const pl = soundBottom({ ...newPlayer(), equipped: { ...newPlayer().equipped, rod: 'can_quai_vat_30', line: 'day_60', hook: 'luoi_12' } }, amazon)
    for (let casts = 0; casts < 5000; casts++) {
      let s: GameState = reduce(cfg, { ...initialState(0), casts }, { type: 'charge', t: 0 })
      s = reduce(cfg, s, { type: 'release', t: 600, hour: 9, setup: setupFor(pl, amazon, 28) })
      const b = s.bite!
      if (b.empty || !rollCaiman(amazon, cfg.seed ^ (s.casts * 104729))) continue
      const at = b.strikeOpen + 50
      s = reduce(cfg, reduce(cfg, s, { type: 'tick', t: at }), { type: 'strike', t: at })
      if (s.fight?.hookedCaiman) return s
    }
    throw new Error('không ra cá sấu')
  }

  it("reducer: dính cá sấu thì có cờ hookedCaiman, không có con săn mồi nào rình; 'Cắt dây' ra kết quả caiman_cut", () => {
    const s = hookCaiman()
    expect(s.phase).toBe('fighting')
    expect(s.fight!.ambush).toBeUndefined()
    const t = s.lastTick + 1000
    const cut = reduce(cfg, reduce(cfg, s, { type: 'tick', t }), { type: 'cut', t })
    expect(cut.phase).toBe('result')
    expect(cut.result).toEqual({ kind: 'caiman_cut', cutWear: c.cutWear })
  })

  it('reducer: cố ghì quá lâu thì gãy cần (kết quả có cờ caiman); cắt dây khi không có cá sấu thì không làm gì', () => {
    let s = hookCaiman()
    s = reduce(cfg, s, { type: 'reel', t: s.lastTick, on: true })
    for (let t = s.lastTick + 100; s.phase === 'fighting' && t < s.lastTick + 10_000; t += 100) s = reduce(cfg, s, { type: 'tick', t })
    expect(s.result).toMatchObject({ kind: 'rod_broke', caiman: true })
    const fish: GameState = { ...initialState(0), phase: 'fighting', fight: initFight(piranha, 500, 8, 1) }
    expect(reduce(cfg, fish, { type: 'cut', t: 10 })).toBe(fish)
  })
})

describe('mưa lũ', () => {
  it('khoảng 1/4 số ngày, tất định theo ngày; chỉ ở hồ có flood', () => {
    let n = 0
    const days = 2000
    for (let d = 0; d < days; d++) {
      const day = new Date(Date.UTC(2027, 0, 1) + d * 86_400_000).toISOString().slice(0, 10)
      if (isFloodDay(day, amazon.id, amazon.flood!.chance)) n++
      expect(isFloodDay(day, amazon.id, amazon.flood!.chance)).toBe(isFloodDay(day, amazon.id, amazon.flood!.chance))
    }
    expect(n / days).toBeGreaterThan(0.21)
    expect(n / days).toBeLessThan(0.29)
    for (let d = 0; d < 200; d++) expect(weatherFor(Date.UTC(2027, 0, 1) + d * 86_400_000, pond, 'UTC').flood).toBeUndefined()
  })

  it('ngày lũ: trời mưa, nước mát hơn không khí; ngày thường ở Amazon y như thời tiết gốc', () => {
    let seen = 0
    for (let d = 0; d < 200; d++) {
      const w = weatherFor(Date.UTC(2027, 0, 1) + d * 86_400_000, amazon, 'UTC')
      if (!w.flood) continue
      seen++
      expect(w.kind).toBe('rain')
      expect(w.tempC).toBeLessThanOrEqual(30)
      expect(w.waterTempC).toBeLessThan(w.tempC)
    }
    expect(seen).toBeGreaterThan(20)
  })

  it('cá to hơn, nhiều huyền thoại hơn, phao báo nhỏ đi', () => {
    const hai = speciesOf('hai_tuong')
    expect(lakeWeightMul(hai, amazon, true)).toBe(amazon.legendaryMul! * amazon.flood!.legendaryMul)
    expect(lakeWeightMul(hai, amazon, false)).toBe(amazon.legendaryMul)
    expect(lakeWeightMul(speciesOf('hoang_de'), amazon, true)).toBe(1)
    expect(lakeWeightMul(hai, pond, true)).toBe(1)
    expect(floodWeight(10_000, 30_000, amazon, true)).toBe(10_000 + 20_000 * amazon.flood!.sizeShift)
    expect(floodWeight(10_000, 30_000, amazon, false)).toBe(10_000)
    expect(floodWeight(10_000, 30_000, pond, true)).toBe(10_000)
    // đo qua planSpeciesBite: cùng seed, ngày lũ cân trung bình to hơn và phao báo nhỏ hơn
    const pl = soundBottom(newPlayer(), amazon)
    let gDry = 0
    let gFlood = 0
    let aDry = 0
    let aFlood = 0
    for (let i = 0; i < 400; i++) {
      const dry = planSpeciesBite(createRng(i), amazon, SPECIES, { castAt: 0, settledAt: 0, hour: 9, setup: setupFor(pl, amazon, 28) })
      const wet = planSpeciesBite(createRng(i), amazon, SPECIES, { castAt: 0, settledAt: 0, hour: 9, setup: setupFor(pl, amazon, 28, 0, 'rain', undefined, true) })
      gDry += dry.weightG
      gFlood += wet.weightG
      aDry += dry.signal.amp
      aFlood += wet.signal.amp
    }
    expect(gFlood).toBeGreaterThan(gDry * 1.1)
    expect(aFlood).toBeLessThan(aDry)
  })
})

describe('hệ số của hồ', () => {
  it('biteRateMul: cá tới nhanh hơn cùng hồ không có hệ số', () => {
    const pl = soundBottom(newPlayer(), amazon)
    const plain = { ...amazon, biteRateMul: 1 }
    const fast = { ...amazon, biteRateMul: 2 }
    let a = 0
    let b = 0
    for (let i = 0; i < 300; i++) {
      const o = { castAt: 0, settledAt: 0, hour: 9, setup: setupFor(pl, amazon, 28) }
      a += planSpeciesBite(createRng(i), plain, SPECIES, o).nibbleStart
      b += planSpeciesBite(createRng(i), fast, SPECIES, o).nibbleStart
    }
    expect(b).toBeLessThan(a * 0.7)
  })

  it('wearMul nhân độ mòn cần; leaderWearMul nhân độ cắn thẻo', () => {
    const f = initFight(speciesOf('hoang_de'), 6000, 10, 3, 6, 2.55, 2.8)
    const done = advanceFight(f, 8000, true)
    expect(fightWear(done, 2.5)).toBeCloseTo(fightWear(done) * 2.5, 0)
    const pir = initFight(piranha, 800, 8, 3, 6, 2.55, 2.8, undefined, 0, 0, { leaderWearMul: amazon.leaderWearMul })
    expect(pir.leaderWear).toBeCloseTo(piranha.leaderWear * amazon.leaderWearMul!)
    expect(initFight(piranha, 800, 8, 3).leaderWear).toBe(piranha.leaderWear)
  })
})

describe('cần cho cá tới 150 kg', () => {
  it('thang độ H kéo dài tới 150 kg: 35H ~87 kg, 50H 150 kg', () => {
    expect(rodMaxG(25)).toBeLessThan(rodMaxG(35))
    expect(rodMaxG(35)).toBeGreaterThan(80_000)
    expect(rodMaxG(35)).toBeLessThan(95_000)
    expect(rodMaxG(50)).toBe(150_000)
    expect(rodFit(50, 140_000).verdict).toBe('ok')
    expect(rodFit(25, 100_000).verdict).toBe('weak')
  })

  it('cá 100 kg: cần 25H gãy, đứt nhiều hơn hẳn cần 50H (cùng dây 6.0, người kéo đúng bài)', () => {
    const line = GEAR.lines.find((l) => l.id === 'day_60')!
    const rate = (rodId: string) => {
      const rod = GEAR.rods.find((r) => r.id === rodId)!
      const fit = rodFit(rod.ratingH, 100_000)
      const rs = rod.strength * fit.strengthMul
      let broke = 0
      for (let seed = 0; seed < 60; seed++) {
        let f = initFight(speciesOf('hai_tuong'), 100_000, 12, seed, rs * line.strength, rs, line.strength, 150_000, fit.tearChance, fit.snapChance)
        for (let i = 0; i < 3000 && outcomeOf(f) === 'fighting'; i++) f = advanceFight({ ...f, rodSide: (-f.fishDir) as -1 | 0 | 1 }, STEP_MS, f.tension < 0.75)
        if (outcomeOf(f) === 'broke') broke++
      }
      return broke / 60
    }
    const weak = rate('can_san_khung')
    const big = rate('can_quai_vat_30')
    expect(weak).toBeGreaterThan(big + 0.25)
  })
})

describe('cá nhảy văng lưỡi (shakeOff)', () => {
  it('loài có shakeOff tuột lưỡi kiểu "thrown"; loài khác không bao giờ', () => {
    const payara = speciesOf('ma_ca_rong')
    expect(payara.shakeOff).toBeGreaterThan(0)
    let thrown = 0
    for (let seed = 0; seed < 200; seed++) {
      const f = advanceFight(initFight(payara, 6000, 10, seed, 6, 2.55, 2.8), 30_000, false)
      if (f.unhooked === 'thrown') thrown++
      const calm = advanceFight(initFight({ ...payara, shakeOff: 0 }, 6000, 10, seed, 6, 2.55, 2.8), 30_000, false)
      expect(calm.unhooked).not.toBe('thrown')
    }
    expect(thrown).toBeGreaterThan(20)
  })
})
