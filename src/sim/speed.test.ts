import { describe, expect, it } from 'vitest'
import { GEAR, LOCATIONS, SPECIES } from '../content'
import { planSpeciesBite } from './bite'
import { createRng } from './rng'
import type { Setup } from './setup'
import { GAME_HOUR_MS, GAME_SPEED, ticketMs, TIME_SCALE } from './speed'
import { nextVisit } from './wildlife'

/** Game nhanh gấp GAME_SPEED (chốt 2026-12-02): chờ cá, mồi rã, sinh vật ghé, vé; cửa sổ giật vẫn theo giờ thật. */
const pond = LOCATIONS.find((l) => l.id === 'ho_dong_xanh')!
const setup: Setup = {
  bait: { fishy: 0.6, sweet: 0.3, sour: 0.3, loose: 0.5 },
  rig: GEAR.rigs[0]!,
  float: GEAR.floats[0]!,
  line: GEAR.lines[0]!,
  depthCm: null,
  waterTempC: 28,
  strength: 1,
  castBonusM: 0,
}
const plan = (seed: number, timeScale: number) =>
  planSpeciesBite(createRng(seed), pond, SPECIES, { castAt: 0, settledAt: 3000, hour: 10, timeScale, setup })

describe('tốc độ game', () => {
  it('x2: timeScale mặc định 0,5; một giờ vé = 30 phút thật', () => {
    expect(GAME_SPEED).toBe(2)
    expect(TIME_SCALE).toBe(0.5)
    expect(GAME_HOUR_MS).toBe(30 * 60_000)
    expect(ticketMs(1)).toBe(30 * 60_000)
    expect(ticketMs(4)).toBe(2 * 3_600_000)
  })

  it('cá tới rỉa và mồi rã nhanh gấp GAME_SPEED; cửa sổ giật giữ nguyên', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const slow = plan(seed, 1)
      const fast = plan(seed, TIME_SCALE)
      expect(fast.speciesId).toBe(slow.speciesId)
      expect(fast.weightG).toBe(slow.weightG)
      expect(fast.nibbleStart - 3000).toBeCloseTo((slow.nibbleStart - 3000) / GAME_SPEED, 6)
      expect(fast.dissolveAt - 3000).toBeCloseTo((slow.dissolveAt - 3000) / GAME_SPEED, 6)
      if (!fast.beat && !slow.beat) expect(fast.strikeClose - fast.strikeOpen).toBeCloseTo(slow.strikeClose - slow.strikeOpen, 6)
    }
  })

  it('sinh vật ghé thường gấp GAME_SPEED', () => {
    const slow = nextVisit(createRng(5), 'ben_song_lang', 12, 'sunny', 1000, 1)!
    const fast = nextVisit(createRng(5), 'ben_song_lang', 12, 'sunny', 1000, TIME_SCALE)!
    expect(fast.creatureId).toBe(slow.creatureId)
    expect(fast.at - 1000).toBeCloseTo((slow.at - 1000) / GAME_SPEED, 6)
    expect(fast.untilMs).toBe(slow.untilMs)
  })
})
