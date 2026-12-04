import { describe, expect, it } from 'vitest'
import { LOCATIONS, locationOf, SPECIES, speciesOf } from '../src/content'
import { advanceFight, type FightState, initFight, outcomeOf, STEP_MS } from '../src/sim/fight'
import { createRng } from '../src/sim/rng'
import { fightFloorMs, minFightMs, shiftWeightCapG } from './plausible'
import { GAME_SPEED, ticketMs } from '../src/sim/speed'

/**
 * Sàn thời gian kéo cá phải đúng với sim thật: kéo bằng nhiều kiểu (kể cả kiểu máy kéo nhanh nhất có thể),
 * nhiều seed, mọi loài, nhiều cân nặng, mọi bộ đồ; con nào vớt được cũng phải tốn ít nhất ngần ấy thời gian.
 */
type Strategy = (f: FightState, rnd: () => number) => boolean

const STRATEGIES: Record<string, { every: number; reel: Strategy }> = {
  // như fightUntilLandable trong tests/e2e/helpers.ts: nhìn dây mỗi 120 ms, ghì khi căng dưới 0,7
  e2e: { every: 120, reel: (f) => f.tension < 0.7 },
  // máy phản xạ 50 ms, ghì sát giới hạn đứt dây
  sat_gioi_han: { every: 50, reel: (f) => f.tension < 0.98 },
  // ghì liên tục (dễ đứt, nhưng con nào lên được thì lên nhanh)
  ghi_mai: { every: 50, reel: () => true },
  // ghì vượt ngưỡng một chút, cược vào khoảng đỡ sốc 400 ms của cần
  liều: { every: 50, reel: (f) => f.overloadMs < 300 },
  // người bấm lung tung
  ngau_nhien: { every: 150, reel: (_f, r) => r() < 0.6 },
}

const GEAR = [1, 1.3 * 1.3, 1.7 * 1.7] // cần tre + dây 1.0, carbon + 1.5, cần cứng + 2.5

function fight(f0: FightState, s: { every: number; reel: Strategy }, rnd: () => number): FightState {
  let f = f0
  let reeling = false
  for (let t = 0; t < 20 * 60_000; t += STEP_MS) {
    if (t % s.every < STEP_MS) {
      reeling = s.reel(f, rnd)
      // dòng cần ngược hướng cá chạy: đúng bài, cá mất sức nhanh nhất
      f = { ...f, rodSide: f.fishDir === 0 ? 0 : f.fishDir === 1 ? -1 : 1 }
    }
    f = advanceFight(f, STEP_MS, reeling)
    if (outcomeOf(f) !== 'fighting') break
  }
  return f
}

describe('thời gian kéo cá tối thiểu (chống gian lận)', () => {
  it('mọi con cá vớt được trong sim thật đều tốn ít nhất sàn lý thuyết (và gấp đôi mức server đòi)', () => {
    let landed = 0
    let tightest = Infinity
    for (const sp of SPECIES) {
      const locs = LOCATIONS.filter((l) => l.species.some((x) => x.id === sp.id))
      const [lo, hi] = sp.weightG
      const weights = [lo, Math.round((lo + sp.typicalG) / 2), sp.typicalG, Math.round((sp.typicalG + hi) / 2), hi]
      for (const loc of locs)
        for (const weightG of weights)
          for (const strength of GEAR)
            for (const [name, s] of Object.entries(STRATEGIES))
              for (let seed = 1; seed <= 6; seed++) {
                const rnd = createRng(seed * 31 + weightG)
                const [dMin, dMax] = loc.castDistanceM
                const distance = dMin + (dMax - dMin) * rnd()
                const end = fight(initFight(sp, weightG, distance, seed * 7919 + weightG, strength, Math.sqrt(strength), Math.sqrt(strength)), s, rnd)
                if (outcomeOf(end) !== 'landable') continue
                landed++
                const floor = fightFloorMs(sp, weightG, dMin)
                tightest = Math.min(tightest, end.elapsedMs / floor)
                expect(end.elapsedMs, `${sp.id} ${weightG} g, ${name}, seed ${seed}`).toBeGreaterThanOrEqual(floor)
                expect(end.elapsedMs).toBeGreaterThanOrEqual(2 * minFightMs(sp, weightG, dMin))
              }
    }
    // đủ nhiều trận để có ý nghĩa, và sàn không quá lỏng (kiểu kéo nhanh nhất chạm gần tới sàn)
    expect(landed).toBeGreaterThan(1500)
    expect(tightest).toBeLessThan(3)
  }, 60_000) // 39 loài × nhiều trận kéo: trên máy CI có lúc quá 5 s mặc định (run 47298393668)

  it('cá to cần lâu hơn cá nhỏ; con cá vô lý (25 kg lên bờ sau 1 giây) bị bắt', () => {
    const tram = speciesOf('tram_den')
    expect(minFightMs(tram, 25_000)).toBeGreaterThan(1000)
    expect(minFightMs(tram, 25_000)).toBeGreaterThan(minFightMs(tram, 2000))
    expect(minFightMs(speciesOf('muong'), 30)).toBeGreaterThan(500)
  })

  it('trần cân nặng mỗi ca: 300 kg đầu ca (đủ hai con gần tối đa ở Sông Amazon), thêm 600 kg mỗi giờ game (game x2: 30 phút thật)', () => {
    expect(GAME_SPEED).toBe(2)
    expect(shiftWeightCapG(0)).toBe(300_000)
    expect(shiftWeightCapG(30 * 60_000)).toBe(900_000)
    expect(shiftWeightCapG(15 * 60_000)).toBe(600_000)
    // ca ngắn may mắn ở Sông Amazon: hai con 150 kg liền nhau vẫn lọt trần
    const amazonMax = Math.max(...SPECIES.filter((s) => locationOf('song_amazon').species.some((x) => x.id === s.id)).map((s) => s.weightG[1]))
    expect(shiftWeightCapG(0)).toBeGreaterThanOrEqual(2 * amazonMax)
    // vé 4 giờ (2 giờ thật): người chơi chăm ở hồ núi (60 kg/giờ game, x2 tốc độ) còn cách trần rất xa
    expect(shiftWeightCapG(ticketMs(4))).toBeGreaterThan(4 * 60_000 * 2)
    expect(shiftWeightCapG(-5)).toBe(300_000)
  })
})
