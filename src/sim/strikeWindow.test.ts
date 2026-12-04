import { describe, expect, it } from 'vitest'
import { type Location, LOCATIONS, SPECIES, speciesOf } from '../content'
import { floatOffset, judgeStrike, MIN_BEAT_LIFT_MS, planSpeciesBite, roundsOf, STRIKE_GRACE_SEC, strikeWindowSec } from './bite'
import { createRng } from './rng'

/** Góp ý 2026-12-04: cửa sổ giật mọi loài dài thêm STRIKE_GRACE_SEC (1 s), người chơi ở tab khác kịp quay lại giật. */
const solo = (id: string): Location => ({ ...LOCATIONS[0]!, species: [{ id, weight: 1 }], waitSec: [10, 10] })
const plan = (s: (typeof SPECIES)[number], seed: number, timeScale = 1) =>
  planSpeciesBite(createRng(seed), { ...solo(s.id) }, [s], { castAt: 0, settledAt: 0, hour: 12, timeScale })

describe('cửa sổ giật', () => {
  it('thêm đúng 1 s vào windowSec của mọi loài', () => {
    expect(STRIKE_GRACE_SEC).toBe(1)
    for (const s of SPECIES) expect(strikeWindowSec(s), s.id).toBeCloseTo(s.bite.windowSec + 1, 9)
  })

  it('mọi loài, mọi đợt: cửa sổ (hoặc mỗi lần khựng) = windowSec + 1 s; chế độ nhanh không thu nhỏ', () => {
    for (const s of SPECIES) {
      const want = (s.bite.windowSec + 1) * 1000
      for (const scale of [1, 0.5, 0.1, 0.02]) {
        for (let seed = 1; seed <= 5; seed++) {
          const p = plan(s, seed, scale)
          const b = p.beat
          if (b) expect(b.pauseMs, `${s.id} x${scale}`).toBeCloseTo(want, 6)
          const len = b ? (b.count - 1) * b.periodMs + b.pauseMs : want
          for (const r of roundsOf(p)) expect(r.strikeClose - r.strikeOpen, `${s.id} x${scale}`).toBeCloseTo(len, 6)
        }
      }
    }
  })

  it('timeScale > 1 (chậm) thì cửa sổ giãn theo, như trước', () => {
    const s = speciesOf('ro_phi_den')
    const p = plan(s, 3, 2)
    expect(p.strikeClose - p.strikeOpen).toBeCloseTo(strikeWindowSec(s) * 2000, 6)
  })

  it('giật được ở giây cuối của cửa sổ mới (trước đây đã muộn)', () => {
    for (const s of SPECIES.filter((x) => !x.bite.signal.beats)) {
      const p = plan(s, 11)
      const lateOld = p.strikeOpen + s.bite.windowSec * 1000 + 500
      expect(judgeStrike(p, lateOld), s.id).toBe('hooked')
      expect(judgeStrike(p, p.strikeClose + 1), s.id).toBe('too_late')
    }
  })
})

describe('dung dinh: nhịp đủ dài cho lần khựng mới', () => {
  const beaters = SPECIES.filter((s) => s.bite.signal.beats)

  it('có ít nhất một loài ăn theo nhịp (diếc)', () => {
    expect(beaters.map((s) => s.id)).toContain('diec')
  })

  it('mọi loài ăn theo nhịp: liftMs = periodMs − pauseMs > 0 (≥ MIN_BEAT_LIFT_MS), mọi tốc độ', () => {
    for (const s of beaters) {
      for (const scale of [1, 0.5, 0.05]) {
        for (let seed = 1; seed <= 40; seed++) {
          const b = plan(s, seed, scale).beat!
          expect(b.periodMs - b.pauseMs, `${s.id} seed ${seed}`).toBeGreaterThanOrEqual(MIN_BEAT_LIFT_MS)
        }
      }
    }
  })

  it('diếc: nhịp 0,95–1,15 s ngắn hơn lần khựng 1,6 s nên được nới thành 2,6 s; mốc ăn thật vẫn khớp nhịp', () => {
    const s = speciesOf('diec')
    expect(s.bite.decoy.everySec[1] * 1000).toBeLessThan(strikeWindowSec(s) * 1000 + MIN_BEAT_LIFT_MS)
    for (let seed = 1; seed <= 20; seed++) {
      const p = plan(s, seed)
      const b = p.beat!
      expect(b.periodMs).toBeCloseTo(strikeWindowSec(s) * 1000 + MIN_BEAT_LIFT_MS, 6)
      const lift = b.periodMs - b.pauseMs
      expect(((p.strikeOpen - lift - p.nibbleStart) / b.periodMs) % 1).toBeCloseTo(0, 6)
      // phao nâng liên tục trước lúc khựng đầu, không nhảy
      expect(Number.isFinite(floatOffset(p, p.strikeOpen - lift / 2))).toBe(true)
      for (let k = 0; k < b.count; k++) {
        const pause = p.strikeOpen + k * b.periodMs
        expect(judgeStrike(p, pause + b.pauseMs - 10)).toBe('hooked')
        if (k < b.count - 1) expect(judgeStrike(p, pause + b.pauseMs + lift / 2)).toBe('too_early')
      }
    }
  })

  it('nhịp ngắn hơn lần khựng thì nới; nhịp đã đủ dài thì giữ nguyên số rút', () => {
    const diec = speciesOf('diec')
    const withBite = (windowSec: number, everySec: readonly [number, number]) => ({
      ...diec,
      bite: { ...diec.bite, windowSec, decoy: { ...diec.bite.decoy, everySec: [...everySec] as [number, number] } },
    })
    // khựng 2 + 1 = 3 s, nhịp 3–3,2 s: thiếu khoảng nâng, nới thành 4 s
    const short = withBite(2, [3, 3.2])
    for (let seed = 1; seed <= 10; seed++) {
      const b = plan(short, seed).beat!
      expect(b.pauseMs).toBeCloseTo(3000, 6)
      expect(b.periodMs).toBeCloseTo(4000, 6)
    }
    // khựng 0,6 + 1 = 1,6 s, nhịp 5–6 s: đủ dài, không đổi
    const long = withBite(0.6, [5, 6])
    for (let seed = 1; seed <= 10; seed++) {
      const b = plan(long, seed).beat!
      expect(b.periodMs).toBeGreaterThanOrEqual(5000)
      expect(b.periodMs).toBeLessThanOrEqual(6000)
    }
  })
})
