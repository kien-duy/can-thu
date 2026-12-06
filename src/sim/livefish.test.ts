/**
 * Mồi cá sống ở Sông Amazon (chủ dự án yêu cầu 2026-12-05): cá khủng cắn nhiều hơn và to hơn, cá sấu có khi đớp mất
 * con cá mồi. Mồi khác, hồ khác ra y như trước.
 */
import { describe, expect, it } from 'vitest'
import { liveBaitOf, locationOf, SPECIES, speciesOf } from '../content'
import { newPlayer, setupFor, soundBottom } from '../game/player'
import { biteOdds, planSpeciesBite } from './bite'
import { BAIT_TAKE_MS, planBaitTake } from './caiman'
import { type GameConfig, type GameState, initialState, reduce } from './game'
import { createRng } from './rng'
import { giantMul, giantWeight } from './setup'

const amazon = locationOf('song_amazon')
const caMoi = liveBaitOf('ca_moi')!
const tom = liveBaitOf('tom_song')!
const fishPlayer = soundBottom({ ...newPlayer(), liveStock: { ca_moi: 50 }, hookBait: 'ca_moi' }, amazon)
const shrimpPlayer = soundBottom({ ...newPlayer(), liveStock: { tom_song: 50 }, hookBait: 'tom_song' }, amazon)
const giant = (id: string) => ['very_rare', 'legendary'].includes(speciesOf(id).rarity)

describe('mồi cá sống: nội dung', () => {
  it('chỉ dùng ở Sông Amazon, là mồi cá, làm được từ cá câu được tới 5 kg', () => {
    expect(caMoi.onlyAt).toEqual(['song_amazon'])
    expect(caMoi.fish).toBeDefined()
    expect(caMoi.fromCatch?.maxG).toBe(5000)
    expect(amazon.caiman?.baitTake).toBeDefined()
    // mồi sống khác không đổi gì
    for (const id of ['giun', 'tom_song', 'tep']) {
      expect(liveBaitOf(id)!.fish, id).toBeUndefined()
      expect(liveBaitOf(id)!.onlyAt, id).toBeUndefined()
    }
  })
})

describe('mồi cá sống: cá khủng', () => {
  it('giantMul: chỉ cá rất hiếm và huyền thoại, chỉ mồi cá', () => {
    const fishSetup = { live: caMoi }
    expect(giantMul(speciesOf('hai_tuong'), fishSetup)).toBe(caMoi.fish!.rareMul)
    expect(giantMul(speciesOf('ro_song_nile'), fishSetup)).toBe(caMoi.fish!.rareMul)
    expect(giantMul(speciesOf('ma_ca_rong'), fishSetup)).toBe(1)
    expect(giantMul(speciesOf('piranha'), fishSetup)).toBe(1)
    expect(giantMul(speciesOf('hai_tuong'), { live: tom })).toBe(1)
    expect(giantMul(speciesOf('hai_tuong'), undefined)).toBe(1)
  })

  it('giantWeight: kéo cân về phía cân tối đa sizeShift phần đường; không vượt cân tối đa; mồi khác giữ nguyên', () => {
    const shift = caMoi.fish!.sizeShift
    expect(giantWeight(10_000, 30_000, { live: caMoi })).toBe(Math.round(10_000 + 20_000 * shift))
    expect(giantWeight(30_000, 30_000, { live: caMoi })).toBe(30_000)
    expect(giantWeight(10_000, 30_000, { live: tom })).toBe(10_000)
    expect(giantWeight(10_000, 30_000, undefined)).toBe(10_000)
  })

  it('biteOdds: phần cá khủng gấp nhiều lần mồi tôm sống, cùng giờ, cùng chỗ', () => {
    const share = (pl: typeof fishPlayer, hour: number) => {
      let a = 0
      for (const [id, p] of biteOdds(amazon, SPECIES, hour, setupFor(pl, amazon, 28))) if (giant(id)) a += p
      return a
    }
    for (const hour of [6, 21]) {
      const f = share(fishPlayer, hour)
      const s = share(shrimpPlayer, hour)
      expect(f, `${hour} giờ`).toBeGreaterThan(s * 2)
    }
  })

  it('planSpeciesBite: cá cắn mồi cá to hơn hẳn (trung bình), cùng seed', () => {
    let fishG = 0
    let shrimpG = 0
    let n = 0
    for (let i = 0; i < 600; i++) {
      const o = { castAt: 0, settledAt: 3000, hour: 9 }
      const f = planSpeciesBite(createRng(i), amazon, SPECIES, { ...o, setup: setupFor(fishPlayer, amazon, 28) })
      const s = planSpeciesBite(createRng(i), amazon, SPECIES, { ...o, setup: setupFor(shrimpPlayer, amazon, 28) })
      if (f.speciesId !== s.speciesId) continue
      n++
      fishG += f.weightG
      shrimpG += s.weightG
      expect(f.weightG).toBeGreaterThanOrEqual(s.weightG)
    }
    expect(n).toBeGreaterThan(50)
    expect(fishG).toBeGreaterThan(shrimpG * 1.1)
  })
})

describe('mồi cá sống: cá sấu đớp mồi', () => {
  const take = amazon.caiman!.baitTake!
  const o = { settledAt: 3000, scale: 1, fishAt: Infinity, dissolveAt: Infinity, amp: 1 }

  it('planBaitTake: tất định; đúng tỉ lệ chance; lôi chìm một cái rồi mồi mất, không giật dính được', () => {
    expect(planBaitTake(createRng(7), amazon, o)).toEqual(planBaitTake(createRng(7), amazon, o))
    let n = 0
    for (let i = 0; i < 2000; i++) {
      const r = planBaitTake(createRng(i), amazon, o)
      if (!r) continue
      n++
      expect(r.strip).toMatchObject({ by: 'caiman', cleaned: true, hookable: false })
      expect(r.strip.start).toBeGreaterThanOrEqual(o.settledAt + take.atSec[0] * 1000)
      expect(r.strip.start).toBeLessThanOrEqual(o.settledAt + take.atSec[1] * 1000)
      expect(r.strip.end - r.strip.start).toBeGreaterThanOrEqual(BAIT_TAKE_MS[0])
      expect(r.strip.end - r.strip.start).toBeLessThanOrEqual(BAIT_TAKE_MS[1])
      expect(r.twitches).toHaveLength(1)
    }
    expect(n / 2000).toBeGreaterThan(take.chance * 0.8)
    expect(n / 2000).toBeLessThan(take.chance * 1.2)
  })

  it('cá thật tới trước, hoặc hồ không có cá sấu, thì không có gì', () => {
    for (let i = 0; i < 300; i++) {
      expect(planBaitTake(createRng(i), amazon, { ...o, fishAt: o.settledAt + 1000 })).toBeUndefined()
      expect(planBaitTake(createRng(i), locationOf('ho_dong_xanh'), o)).toBeUndefined()
    }
  })

  it('planSpeciesBite: chỉ mồi cá mới bị cá sấu đớp; bị đớp thì lượt thành lưỡi trống lúc cá sấu nhả', () => {
    let taken = 0
    for (let i = 0; i < 800; i++) {
      const opt = { castAt: 0, settledAt: 3000, hour: 9 }
      const f = planSpeciesBite(createRng(i), amazon, SPECIES, { ...opt, setup: setupFor(fishPlayer, amazon, 28) })
      const s = planSpeciesBite(createRng(i), amazon, SPECIES, { ...opt, setup: setupFor(shrimpPlayer, amazon, 28) })
      expect(s.strip?.by).toBeUndefined()
      if (f.strip?.by === 'caiman') {
        taken++
        expect(f.empty).toBe(true)
        expect(f.dissolveAt).toBe(f.strip.end)
      }
    }
    expect(taken).toBeGreaterThan(20)
  })

  it('reducer: giật lúc cá sấu đang lôi thì hụt, để yên thì "Cá sấu đớp mất cá mồi"; cả hai đều mất mồi', () => {
    const cfg: GameConfig = { location: amazon, species: SPECIES, seed: 5, timeScale: 1 }
    let seen = 0
    for (let c = 0; c < 400; c++) {
      let s: GameState = reduce(cfg, { ...initialState(0), casts: c }, { type: 'charge', t: 0 })
      s = reduce(cfg, s, { type: 'release', t: 600, hour: 9, setup: setupFor(fishPlayer, amazon, 28) })
      const st = s.bite!.strip
      if (st?.by !== 'caiman') continue
      seen++
      const mid = (st.start + st.end) / 2
      const hit = reduce(cfg, reduce(cfg, s, { type: 'tick', t: mid }), { type: 'strike', t: mid })
      expect(hit.phase).toBe('result')
      expect(hit.result).toEqual({ kind: 'stripped', by: 'caiman' })
      const idle = reduce(cfg, s, { type: 'tick', t: st.end + 10 })
      expect(idle.result).toEqual({ kind: 'stripped', by: 'caiman' })
    }
    expect(seen).toBeGreaterThan(10)
  })
})
