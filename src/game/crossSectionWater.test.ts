import { describe, expect, it } from 'vitest'
import { GEAR, LOCATIONS, SPECIES } from '../content'
import { planSpeciesBite } from '../sim/bite'
import { initFight } from '../sim/fight'
import { chargePower, CHARGE_FULL_MS, type GameConfig, initialState, MIN_POWER, reduce } from '../sim/game'
import { createRng } from '../sim/rng'
import { newPlayer, setupFor } from './player'
import {
  AMBIENT_SCALE,
  ambientPose,
  ambientShadows,
  biteShadow,
  bottomAt,
  castFlight,
  castFlightMs,
  castReach,
  CHUM_LOOK,
  CHUM_SHOW_MS,
  chumCloud,
  chumThrow,
  fishOutline,
  hookedShadow,
  keepInWater,
  sceneLayout,
  type SceneLayout,
  type ShadowPose,
  shadowSize,
  xAtMetres,
} from './crossSection'

/**
 * Mặt cắt 2D: bóng cá luôn nằm trong nước (không chui vào vách bờ, đáy), và phao rơi theo đúng khoảng cách sim
 * tính từ lực quăng (quăng nhẹ gần bờ, hết sức ra xa), ở mọi khung: điện thoại dọc, ngang, máy tính, máy tính bảng.
 */
const VIEWS = [
  [375, 812],
  [390, 844],
  [360, 640],
  [768, 1024],
  [812, 375],
  [1280, 800],
  [1280, 720],
  [1920, 1080],
] as const
const layouts = VIEWS.flatMap(([w, h]) => [0.6, 1, 1.35].map((depthRatio) => sceneLayout(w, h, { depthRatio })))

/** Điểm viền nào của bóng cá ra ngoài nước: lấn vách bờ, nhô khỏi mặt, lấn đáy (cho phép chạm sát `slack` đơn vị). */
function outOfWater(l: SceneLayout, p: ShadowPose, scale: number, slack = 0): string[] {
  return fishOutline(p, scale)
    .filter((q) => q.x <= l.bankX || q.y <= l.waterY || q.y > bottomAt(l, q.x) + slack * l.k + 0.01)
    .map((q) => `${l.w}x${l.h} (${q.x.toFixed(1)}, ${q.y.toFixed(1)}), đáy ${bottomAt(l, q.x).toFixed(1)}`)
}

/** Quăng bằng sim thật: giữ nút ms mili giây rồi thả. */
function castWith(loc: (typeof LOCATIONS)[number], holdMs: number, setup?: ReturnType<typeof setupFor>) {
  const cfg: GameConfig = { location: loc, species: SPECIES, seed: 3, timeScale: 1 }
  let s = reduce(cfg, initialState(0), { type: 'charge', t: 1_000 })
  s = reduce(cfg, s, { type: 'release', t: 1_000 + holdMs, hour: 10, setup })
  return s.cast!
}

describe('mặt cắt 2D: phao rơi theo lực quăng', () => {
  it('quăng nhẹ rơi gần bờ, quăng hết sức rơi xa, ở mọi khung và mọi địa điểm', () => {
    const softMs = Math.ceil(MIN_POWER * CHARGE_FULL_MS) + 1
    expect(chargePower(0, softMs)).toBeGreaterThanOrEqual(MIN_POWER)
    for (const l of layouts) {
      for (const loc of LOCATIONS) {
        const [dMin, dMax] = loc.castDistanceM
        const r = castReach(l, dMin, dMax)
        const soft = xAtMetres(r, castWith(loc, softMs).distanceM)
        const mid = xAtMetres(r, castWith(loc, CHARGE_FULL_MS / 2).distanceM)
        const full = xAtMetres(r, castWith(loc, CHARGE_FULL_MS).distanceM)
        expect(soft).toBeLessThan(mid)
        expect(mid).toBeLessThan(full)
        expect(full).toBeCloseTo(l.castFarX, 5)
        // khác nhau rõ: ít nhất 70% quãng gần–xa, và ít nhất 55 px
        expect(full - soft).toBeGreaterThan(Math.max(55, 0.7 * (l.castFarX - l.castNearX)))
      }
    }
  })

  it('cần quăng xa hơn (thưởng cần) cũng chỉ tới castFarX khi quăng hết sức', () => {
    const loc = LOCATIONS[0]!
    const l = sceneLayout(375, 812)
    for (const rod of GEAR.rods) {
      const p = newPlayer()
      const setup = setupFor({ ...p, equipped: { ...p.equipped, rod: rod.id } }, loc, 27)
      const r = castReach(l, loc.castDistanceM[0], loc.castDistanceM[1] + rod.castBonusM)
      expect(xAtMetres(r, castWith(loc, CHARGE_FULL_MS, setup).distanceM)).toBeCloseTo(l.castFarX, 5)
      expect(xAtMetres(r, castWith(loc, 200, setup).distanceM)).toBeLessThan(l.castNearX + 0.2 * (l.castFarX - l.castNearX))
    }
  })

  it('chỗ phao rơi luôn trong vùng nước đủ sâu, không chui dưới khung phao cận cảnh sát mép phải', () => {
    for (const l of layouts) {
      const portrait = l.w < l.h
      expect(l.castNearX).toBeGreaterThan(l.bankX + 20 * l.k)
      expect(l.castFarX).toBeGreaterThan(l.castNearX + 39 * l.k)
      expect(l.castFarX).toBeLessThanOrEqual(l.w - (portrait ? 110 : 160))
      // đủ sâu cho dây dưới phao, chì, lưỡi, mồi (khoảng 45 đơn vị) và bóng cá quanh mồi
      expect(bottomAt(l, l.castNearX) - l.waterY).toBeGreaterThan(60 * l.k)
    }
  })

  it('mét → px tăng dần, liền mạch: 0 m sát mép bờ, cá lấy dây thì ra xa tới sát mép phải', () => {
    const l = sceneLayout(1280, 800)
    const r = castReach(l, 5, 9)
    expect(xAtMetres(r, 0)).toBeCloseTo(r.edgeX, 5)
    expect(xAtMetres(r, 5)).toBeCloseTo(l.castNearX, 5)
    let prev = xAtMetres(r, 0)
    for (let m = 0.25; m <= 30; m += 0.25) {
      const x = xAtMetres(r, m)
      expect(x).toBeGreaterThanOrEqual(prev)
      expect(x - prev).toBeLessThan(80)
      expect(x).toBeLessThanOrEqual(l.w)
      prev = x
    }
  })

  it('phao bay từ ngọn cần ra đúng chỗ rơi, vồng lên trên; không bay quá 30% thời gian chìm', () => {
    const from = { x: 100, y: 200 }
    const to = { x: 600, y: 400 }
    expect(castFlight(from, to, 0, 1)).toEqual(from)
    expect(castFlight(from, to, 1, 1)).toEqual(to)
    expect(castFlight(from, to, 0.5, 1).y).toBeLessThan(300)
    expect(castFlightMs({ at: 0, settledAt: 3_000 })).toBe(380)
    expect(castFlightMs({ at: 0, settledAt: 960 })).toBeCloseTo(288, 5)
  })
})

describe('mặt cắt 2D: bóng cá không chui vào bờ', () => {
  it('bóng cá lượn ở mọi khung, mọi lúc: cả thân nằm trong nước', () => {
    const bad: string[] = []
    for (const l of layouts) {
      for (const seed of [1, 3, 42]) {
        for (const a of ambientShadows(seed, 6)) {
          for (let t = 0; t < 120_000; t += 700) {
            bad.push(...outOfWater(l, ambientPose(a, t, l), l.k * AMBIENT_SCALE), ...outOfWater(l, ambientPose(a, t, l, true), l.k * AMBIENT_SCALE))
          }
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([])
  })

  it('bóng lượn quay đầu trước khi tới bờ (đường bơi tự tránh), không phải bị đẩy ra', () => {
    const pushed: string[] = []
    for (const l of layouts) {
      for (const a of ambientShadows(7, 6)) {
        for (let t = 0; t < 60_000; t += 500) {
          const p = ambientPose(a, t, l)
          if (keepInWater(l, p, l.k * AMBIENT_SCALE).x !== p.x) pushed.push(`${l.w}x${l.h} t=${t}`)
        }
      }
    }
    expect(pushed).toEqual([])
  })

  it('cá dính câu, kể cả bị kéo sát bờ hay đang vùng chạy, vẫn nằm trong nước', () => {
    const sp = SPECIES[0]!
    const bad: string[] = []
    for (const l of layouts) {
      const r = castReach(l, 5, 9)
      const f0 = initFight(sp, 800, 9, 1)
      for (const distanceM of [0, 0.5, 1, 2, 4, 7, 9, 12, 20]) {
        for (const phase of [0, 1]) {
          const f = { ...f0, distanceM, surgeUntil: phase ? Number.MAX_SAFE_INTEGER : 0 }
          for (let t = 0; t < 2_000; t += 130) bad.push(...outOfWater(l, hookedShadow(f, 9, 1.15, t, l, r), l.k))
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([])
  })

  it('bóng cá rỉa mồi khi quăng nhẹ nhất (mồi trên dốc gần bờ): không lấn vào vách bờ', () => {
    const pond = LOCATIONS[0]!
    const bad: string[] = []
    for (const l of layouts) {
      const bait = { x: l.castNearX, y: bottomAt(l, l.castNearX) - 5 * l.k }
      for (let seed = 1; seed < 12; seed++) {
        const p = planSpeciesBite(createRng(seed), pond, SPECIES, { castAt: 1_000_000, settledAt: 1_003_000, hour: 10 })
        if (p.empty) continue
        expect(shadowSize(p)).toBeGreaterThan(0)
        for (let t = p.castAt; t < p.castAt + 400_000; t += 250) {
          const b = biteShadow(p, t, bait, l.k)
          if (b) bad.push(...outOfWater(l, keepInWater(l, b, l.k, 10), l.k, 10))
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([])
  })
})

describe('mặt cắt 2D: bóng cá rỉa mồi đi liền mạch dù phải tránh bờ', () => {
  it('quăng gần bờ: mõm cá không nhảy cóc giữa hai khung hình (bước 50 ms)', () => {
    const pond = LOCATIONS[0]!
    for (const l of layouts.filter((_, i) => i % 3 === 1)) {
      const bait = { x: l.castNearX, y: bottomAt(l, l.castNearX) - 5 * l.k }
      for (let seed = 1; seed < 8; seed++) {
        const p = planSpeciesBite(createRng(seed), pond, SPECIES, { castAt: 1_000_000, settledAt: 1_003_000, hour: 10 })
        let prev: ShadowPose | null = null
        let worst = 0
        for (let t = p.castAt; t < p.castAt + 300_000; t += 50) {
          const b = biteShadow(p, t, bait, l.k)
          const f = b && keepInWater(l, b, l.k, 10)
          if (f && prev) worst = Math.max(worst, Math.hypot(f.x - prev.x, f.y - prev.y))
          prev = f
        }
        expect(worst).toBeLessThan(30 * l.k)
      }
    }
  })
})

describe('mặt cắt 2D: xả mồi mở ổ (chỉ để nhìn)', () => {
  const hand = { x: 90, y: 250 }
  it('nắm mồi bay từ tay ra chỗ câu, chạm nước có gợn, chìm, vỡ thành vụn trôi xuống đáy rồi hết', () => {
    for (const l of layouts) {
      const spot = (l.castNearX + l.castFarX) / 2
      const at = 50_000
      expect(chumThrow(1, at, at - 1, hand, spot, l).ripples).toHaveLength(0)
      const flying = chumThrow(1, at, at + 200, hand, spot, l)
      expect(flying.air.length).toBeGreaterThan(0)
      expect(flying.ripples).toHaveLength(CHUM_LOOK.balls)
      for (const r of flying.ripples) expect(Math.abs(r.x - spot)).toBeLessThan(30 * l.k)
      const sinking = chumThrow(1, at, at + CHUM_LOOK.flightMs + CHUM_LOOK.gapMs * CHUM_LOOK.balls + 300, hand, spot, l)
      expect(sinking.air).toHaveLength(0)
      expect(sinking.balls.length).toBeGreaterThan(0)
      const crumbs = [2_500, 4_500, 7_000].map((d) => chumThrow(1, at, at + d, hand, spot, l).crumbs)
      expect(crumbs[0]!.length).toBeGreaterThan(0)
      for (const d of [...sinking.balls, ...crumbs.flat()]) {
        expect(d.x).toBeGreaterThan(l.bankX)
        expect(d.y).toBeGreaterThan(l.waterY)
        expect(d.y).toBeLessThan(bottomAt(l, d.x))
      }
      // vụn trôi xuống dần
      const avg = (c: { y: number }[]) => c.reduce((a, b) => a + b.y, 0) / c.length
      expect(avg(crumbs[1]!)).toBeGreaterThan(avg(crumbs[0]!))
      const after = chumThrow(1, at, at + CHUM_SHOW_MS + 1, hand, spot, l)
      expect(after.air.length + after.balls.length + after.crumbs.length + after.ripples.length).toBe(0)
    }
  })

  it('giảm chuyển động: không bay, nắm mồi hiện luôn ở mặt nước', () => {
    const l = sceneLayout(375, 812)
    const c = chumThrow(1, 0, 100, hand, l.castNearX, l, true)
    expect(c.air).toHaveLength(0)
    expect(c.balls.length).toBeGreaterThan(0)
  })

  it('đám đục ở đáy to, đậm theo mức ổ; hết ổ thì không còn', () => {
    const l = sceneLayout(1280, 800)
    expect(chumCloud(0, 600, l)).toBeNull()
    const weak = chumCloud(0.2, 600, l)!
    const strong = chumCloud(0.9, 600, l)!
    expect(strong.rx).toBeGreaterThan(weak.rx)
    expect(strong.alpha).toBeGreaterThan(weak.alpha)
    expect(strong.cy).toBeLessThan(bottomAt(l, 600))
    expect(strong.cy - strong.ry).toBeGreaterThan(l.waterY)
  })

  it('có ổ thì bóng cá lượn sâu kéo về gần ổ, vẫn nằm trong nước', () => {
    const bad: string[] = []
    for (const l of layouts) {
      const spot = l.castNearX
      const near: number[] = []
      const free: number[] = []
      for (const a of ambientShadows(3, 6)) {
        for (let t = 0; t < 60_000; t += 900) {
          const p = ambientPose(a, t, l, false, { x: spot, level: 1 })
          bad.push(...outOfWater(l, p, l.k * AMBIENT_SCALE))
          near.push(Math.abs(p.x - spot))
          free.push(Math.abs(ambientPose(a, t, l).x - spot))
        }
      }
      const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
      expect(mean(near)).toBeLessThan(mean(free))
    }
    expect(bad.slice(0, 5)).toEqual([])
  })
})
