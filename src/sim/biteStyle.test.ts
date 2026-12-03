import { describe, expect, it } from 'vitest'
import { type Location, LOCATIONS, SPECIES, SpeciesSchema, speciesOf } from '../content'
import { floatOffset, judgeStrike, planSpeciesBite, type SpeciesBitePlan } from './bite'
import { type GameState, waitStatus } from './game'
import { createRng } from './rng'

/** Tập tính ăn mồi riêng từng loài: rô phi, điêu hồng rỉa nhiều rồi ăn dứt khoát; diếc dung dinh, giật phải đúng nhịp. */
const solo = (id: string): Location => ({ ...LOCATIONS[0]!, species: [{ id, weight: 1 }], waitSec: [10, 10] })
const plan = (id: string, seed: number): SpeciesBitePlan =>
  planSpeciesBite(createRng(seed), solo(id), SPECIES, { castAt: 0, settledAt: 0, hour: 12 })

/** Các kiểu người câu, chỉ giật ở đợt rỉa đầu. u: số ngẫu nhiên 0..1 cho tay nhanh chậm. */
const PLAYERS = {
  /** thấy phao động chừng 1/3 nấc là giật (sau 250 ms phản xạ) */
  early: (p: SpeciesBitePlan) => {
    for (let t = p.nibbleStart; t < p.strikeClose + 2000; t += 20) if (Math.abs(floatOffset(p, t)) >= 0.35) return t + 250
    return p.strikeClose + 2000
  },
  /** người chơi trung bình: thấy phao báo ăn thật thì giật, phản xạ 200–700 ms, không canh nhịp */
  average: (p: SpeciesBitePlan, u: number) => p.strikeOpen + 200 + 500 * u,
  /** người đọc phao giỏi: giật trong lúc phao báo, cá ăn theo nhịp thì giật lúc phao khựng */
  good: (p: SpeciesBitePlan, u: number) =>
    p.beat ? p.strikeOpen + 80 + (p.beat.pauseMs - 160) * u : p.strikeOpen + 150 + Math.min(300, p.strikeClose - p.strikeOpen - 200) * u,
  /** giật bừa lúc nào đó trong cửa sổ, không theo nhịp */
  random: (p: SpeciesBitePlan, u: number) => p.strikeOpen + (p.strikeClose - p.strikeOpen) * u,
}
type Player = keyof typeof PLAYERS

const N = 400
function hookRate(id: string, who: Player): number {
  const r = createRng(99)
  let ok = 0
  for (let i = 0; i < N; i++) {
    const p = plan(id, 1000 + i)
    if (judgeStrike(p, PLAYERS[who](p, r())) === 'hooked') ok++
  }
  return ok / N
}

/**
 * Đo trước khi có tập tính riêng (main 5d635b5, 1500 lượt mỗi loài): người giật sớm dính 100% rô phi và điêu hồng
 * (phao chỉ nháy 0,15–0,3 nấc), người trung bình dính trọn vẹn trừ mương (81%); theo trọng số loài từng hồ:
 */
const AVERAGE_BEFORE: Record<string, number> = { ho_dong_xanh: 1.0, ben_song_lang: 0.938, ho_nui_may: 1.0 }
/** hồ mới (2026-12-03) chỉ có cá to, không có mương, diếc: người trung bình dính như hồ núi */
const AVERAGE_NEW = 1.0
/**
 * 2026-12-01, chủ dự án chốt nới khựng của diếc 0,55 s → 0,6 s. Đo 1500 lượt, diếc trước → sau: người giật sớm
 * 33 % → 59 %, người trung bình 70 % → 81 %, giật bừa 61 % → 66 %, người giỏi 100 %. Người trung bình theo trọng số
 * loài: Hồ Đồng Xanh 0,971 → 0,981, Bến sông làng 0,899 → 0,913, Hồ núi Mây 0,947 → 0,966.
 */

describe('tập tính ăn mồi từng loài', () => {
  it('rô phi, điêu hồng: rỉa nhấp nhô lên xuống, ăn thật thì chìm hẳn / nâng hẳn', () => {
    for (const [id, dir] of [
      ['ro_phi_den', 1],
      ['dieu_hong', -1],
    ] as const) {
      let up = 0
      let down = 0
      for (let seed = 1; seed <= 40; seed++) {
        const p = plan(id, seed)
        for (const w of p.twitches.filter((x) => x.at < p.strikeOpen)) {
          if (w.amp > 0) down++
          else up++
          expect(Math.abs(w.amp)).toBeLessThan(1)
        }
        // nhấp nhô dày: trung bình dưới 1,1 s một nhịp trong pha rỉa
        expect(p.twitches.length).toBeGreaterThan((p.strikeOpen - p.nibbleStart) / 1400)
        // ăn thật: lệch 2,5 nấc trở lên và giữ suốt cửa sổ
        for (const f of [0.3, 0.6, 1]) expect(floatOffset(p, p.strikeOpen + (p.strikeClose - p.strikeOpen) * f) * dir).toBeGreaterThanOrEqual(2.4)
      }
      expect(up).toBeGreaterThan(40)
      expect(down).toBeGreaterThan(40)
    }
  })

  it('diếc: phao dung dinh đều nhịp, mốc ăn thật khớp nhịp', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const p = plan('diec', seed)
      const b = p.beat!
      expect(b.count).toBe(3)
      expect(b.pauseMs).toBeLessThan(b.periodMs)
      const nib = p.twitches.filter((w) => w.at < p.strikeOpen)
      // đều: mỗi nửa nhịp một lần, luân phiên nhô lên / nhún xuống, biên độ nhỏ
      nib.forEach((w, i) => {
        expect(w.at).toBeCloseTo(p.nibbleStart + (i * b.periodMs) / 2, 6)
        expect(Math.sign(w.amp)).toBe(i % 2 === 0 ? -1 : 1)
        expect(Math.abs(w.amp)).toBeLessThan(0.25)
      })
      // nâng lên một nhịp (trừ lần khựng) ngay trước khi cá ngậm, tròn số nhịp kể từ lúc bắt đầu rỉa
      const lift = b.periodMs - b.pauseMs
      expect(((p.strikeOpen - lift - p.nibbleStart) / b.periodMs) % 1).toBeCloseTo(0, 6)
      expect(p.strikeClose - p.strikeOpen).toBeCloseTo((b.count - 1) * b.periodMs + b.pauseMs, 6)
      // pha rỉa không bao giờ lệch quá 1/4 nấc; ăn thật nâng rõ hơn hẳn (≥ 0,8 nấc)
      for (let t = p.nibbleStart; t < p.strikeOpen - lift; t += 37) expect(Math.abs(floatOffset(p, t))).toBeLessThanOrEqual(0.25)
      expect(floatOffset(p, p.strikeOpen + 10)).toBeLessThan(-0.8)
    }
  })

  it('diếc: chỉ giật lúc phao khựng mới dính; lúc nhún là sớm; phao đứng yên đúng lúc giật được', () => {
    const p = plan('diec', 5)
    const b = p.beat!
    for (let k = 0; k < b.count; k++) {
      const pause = p.strikeOpen + k * b.periodMs
      // khựng: dính, và phao đứng yên suốt lần khựng
      for (const f of [0.02, 0.5, 0.98]) expect(judgeStrike(p, pause + b.pauseMs * f)).toBe('hooked')
      expect(floatOffset(p, pause + 5)).toBeCloseTo(floatOffset(p, pause + b.pauseMs - 5), 9)
      if (k < b.count - 1) {
        // nhún giữa hai lần khựng: hụt, và phao thấp hơn lúc khựng thấy rõ
        const dip = pause + b.pauseMs + (b.periodMs - b.pauseMs) / 2
        expect(judgeStrike(p, dip)).toBe('too_early')
        expect(floatOffset(p, dip) - floatOffset(p, pause + 5)).toBeGreaterThan(0.25)
      }
    }
    expect(judgeStrike(p, p.strikeClose + 1)).toBe('too_late')
    // gợi ý "Giờ!" chỉ sáng lúc khựng
    const s = { phase: 'waiting', bite: p } as GameState
    expect(waitStatus(s, p.strikeOpen + 100)).toBe('window')
    expect(waitStatus(s, p.strikeOpen + b.pauseMs + 150)).toBe('nibbling')
    expect(waitStatus(s, p.strikeOpen + b.periodMs + 100)).toBe('window')
  })

  it('kế hoạch vẫn tất định theo seed', () => {
    for (const id of ['ro_phi_den', 'diec', 'muong', 'me_hoa']) expect(plan(id, 77)).toEqual(plan(id, 77))
  })

  it('mỗi loài một kiểu báo khớp sổ tay', () => {
    const sig = (id: string) => speciesOf(id).bite
    expect(sig('muong').signal.kind).toBe('dart')
    expect(sig('me_hoa').signal.kind).toBe('slow_rise')
    expect(sig('me_trang').signal.kind).toBe('slow_rise')
    expect(sig('chep').signal.kind).toBe('slow_sink')
    expect(sig('tram_co').signal.kind).toBe('slow_sink')
    expect(sig('lang').decoy.everySec[0]).toBeGreaterThanOrEqual(5)
    // mương: chìm vụt rồi trả ngay khi cửa sổ đóng, không giữ như rô phi
    const m = plan('muong', 3)
    expect(floatOffset(m, m.strikeOpen + 300)).toBeGreaterThan(1.5)
    expect(floatOffset(m, m.strikeClose + 400)).toBe(0)
    // mè: nâng dần, cuối cửa sổ mới cao nhất
    const me = plan('me_hoa', 3)
    expect(floatOffset(me, me.strikeOpen + 300)).toBeGreaterThan(floatOffset(me, me.strikeClose))
    // nhịp chỉ dùng với phao dung dinh
    const bad = { ...speciesOf('ro_phi_den'), bite: { ...speciesOf('ro_phi_den').bite, signal: { kind: 'sink', amp: 3, beats: 3 } } }
    expect(SpeciesSchema.safeParse(bad).success).toBe(false)
  })

  it('cân bằng: giật sớm hụt rô phi, điêu hồng; diếc phải đúng nhịp; người giỏi vẫn dính đều', () => {
    const rate = Object.fromEntries(SPECIES.map((s) => [s.id, Object.fromEntries((Object.keys(PLAYERS) as Player[]).map((w) => [w, hookRate(s.id, w)]))]))
    // trước: 100% (phao chỉ nháy nhỏ, người giật sớm vẫn đợi tới lúc ăn thật)
    for (const id of ['ro_phi_den', 'dieu_hong', 'ro_dong']) expect(rate[id]!.early).toBeLessThan(0.1)
    // diếc: giật bừa trong cửa sổ hụt đáng kể (trước: 0%), người trung bình hụt chừng một phần ba
    expect(rate.diec!.random).toBeGreaterThan(0.45)
    expect(rate.diec!.random).toBeLessThan(0.75)
    expect(rate.diec!.average).toBeGreaterThan(0.75)
    expect(speciesOf('diec').bite.windowSec).toBe(0.6)
    for (const s of SPECIES) {
      expect(rate[s.id]!.good, s.id).toBeGreaterThanOrEqual(0.95)
      expect(rate[s.id]!.average, s.id).toBeGreaterThanOrEqual(0.6)
    }
    // tổng số cá dính mỗi ca của người trung bình lệch không quá 10% so với trước, ở từng hồ
    for (const l of LOCATIONS) {
      const tot = l.species.reduce((a, s) => a + s.weight, 0)
      const avg = l.species.reduce((a, s) => a + s.weight * rate[s.id]!.average!, 0) / tot
      expect(avg / (AVERAGE_BEFORE[l.id] ?? AVERAGE_NEW), l.id).toBeGreaterThan(0.9)
    }
  })
})
