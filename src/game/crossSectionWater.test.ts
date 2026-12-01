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
  CAST_SCALE_BONUS_M,
  castReach,
  castReachAt,
  CHUM_LOOK,
  CHUM_SHOW_MS,
  chumCloud,
  chumThrow,
  facingOf,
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
  it('thang mét chung cho mọi cần: dMax + thưởng tầm quăng lớn nhất (2,5 m của cần cứng 5m4)', () => {
    expect(CAST_SCALE_BONUS_M).toBe(Math.max(...GEAR.rods.map((r) => r.castBonusM)))
    expect(CAST_SCALE_BONUS_M).toBe(2.5)
    const l = sceneLayout(1280, 800)
    expect(castReachAt(l, [5, 9])).toEqual(castReach(l, 5, 11.5))
  })

  it('quăng nhẹ rơi gần bờ, quăng hết sức rơi xa, ở mọi khung, mọi địa điểm, kể cả cần tre (không thưởng tầm quăng)', () => {
    const softMs = Math.ceil(MIN_POWER * CHARGE_FULL_MS) + 1
    expect(chargePower(0, softMs)).toBeGreaterThanOrEqual(MIN_POWER)
    for (const l of layouts) {
      for (const loc of LOCATIONS) {
        const r = castReachAt(l, loc.castDistanceM)
        const soft = xAtMetres(r, castWith(loc, softMs).distanceM)
        const mid = xAtMetres(r, castWith(loc, CHARGE_FULL_MS / 2).distanceM)
        const full = xAtMetres(r, castWith(loc, CHARGE_FULL_MS).distanceM)
        expect(soft).toBeLessThan(mid)
        expect(mid).toBeLessThan(full)
        // cần tre hết sức chưa tới castFarX (chỗ của cần quăng xa nhất), nhưng vẫn quá nửa quãng gần–xa
        expect(full).toBeLessThan(l.castFarX - 10)
        // khác nhau rõ: ít nhất một nửa quãng gần–xa, và ít nhất 40 px (điện thoại dọc ~375 px: quãng gần–xa ~97 px)
        expect(full - soft, `${l.w}×${l.h} ${loc.id}`).toBeGreaterThan(Math.max(40, 0.5 * (l.castFarX - l.castNearX)))
      }
    }
  })

  it('cần quăng xa hơn (thưởng cần) quăng hết sức rơi xa hơn rõ; cần cứng 5m4 tới đúng castFarX', () => {
    for (const [w, h] of [
      [375, 812],
      [1280, 800],
    ] as const) {
      const l = sceneLayout(w, h)
      for (const loc of LOCATIONS) {
        const r = castReachAt(l, loc.castDistanceM)
        const full = (id: string) => {
          const p = newPlayer()
          return xAtMetres(r, castWith(loc, CHARGE_FULL_MS, setupFor({ ...p, equipped: { ...p.equipped, rod: id } }, loc, 27)).distanceM)
        }
        const soft = (id: string) => {
          const p = newPlayer()
          return xAtMetres(r, castWith(loc, 200, setupFor({ ...p, equipped: { ...p.equipped, rod: id } }, loc, 27)).distanceM)
        }
        const bamboo = full('can_tre_36')
        const carbon = full('can_carbon_45')
        const stiff = full('can_cung_54')
        expect(full('canh_tre')).toBeCloseTo(bamboo, 5)
        expect(carbon - bamboo, `${w}×${h} ${loc.id}`).toBeGreaterThan(0.15 * (l.castFarX - l.castNearX))
        expect(stiff).toBeGreaterThan(carbon)
        expect(stiff).toBeCloseTo(l.castFarX, 5)
        for (const rod of GEAR.rods) expect(soft(rod.id)).toBeLessThan(l.castNearX + 0.2 * (l.castFarX - l.castNearX))
      }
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

/**
 * Bóng cá không vẽ lại giật cục: mỗi khung hình (16 ms) mõm, đuôi và hướng mặt chỉ đổi một chút.
 * Trước đây quay đầu là lật ngay (cả thân nhảy sang bên kia mõm), đáy dưới thân đổi bên nên mõm nhảy hàng chục px,
 * và keepInWater lật cá qua lại từng khung khi sát bờ.
 */
describe('mặt cắt 2D: bóng cá trôi đều từng khung hình', () => {
  const FRAME = 16
  const tailOf = (p: ShadowPose, scale: number) => ({ x: p.x - 60 * p.size * scale * facingOf(p), y: p.y })
  const step = (a: ShadowPose, b: ShadowPose, scale: number, k: number) => {
    const ta = tailOf(a, scale)
    const tb = tailOf(b, scale)
    return {
      snout: Math.hypot(b.x - a.x, b.y - a.y) / k,
      tail: Math.hypot(tb.x - ta.x, tb.y - ta.y) / k,
      facing: Math.abs(facingOf(b) - facingOf(a)),
      flipped: b.heading !== a.heading && Math.abs(facingOf(b)) > 0.5,
    }
  }

  it('bóng lượn (có ổ hay không, giảm chuyển động hay không): quay đầu êm, không nhảy, không lật', () => {
    let snout = 0
    let tail = 0
    let facing = 0
    let turns = 0
    for (const l of layouts) {
      const scale = l.k * AMBIENT_SCALE
      for (const seed of [3, 42]) {
        for (const lure of [undefined, { x: l.castNearX, level: 1 }]) {
          for (const calm of [false, true]) {
            for (const a of ambientShadows(seed, 6)) {
              let prev = ambientPose(a, 0, l, calm, lure)
              // mỗi bóng quay đầu ít nhất hai lần (chu kỳ tới 60 s, giảm chuyển động chậm gấp đôi)
              for (let t = FRAME; t < (calm ? 75_000 : 40_000); t += FRAME) {
                const p = ambientPose(a, t, l, calm, lure)
                const d = step(prev, p, scale, l.k)
                snout = Math.max(snout, d.snout)
                tail = Math.max(tail, d.tail)
                facing = Math.max(facing, d.facing)
                if (d.flipped) turns++
                prev = p
              }
            }
          }
        }
      }
    }
    // trước khi sửa: mõm nhảy tới 262 đơn vị, đuôi 282, hướng mặt lật ±1 trong một khung
    expect(snout).toBeLessThan(2.5)
    expect(tail).toBeLessThan(2.5)
    expect(facing).toBeLessThan(0.05)
    expect(turns).toBe(0)
  }, 30_000)

  it('bóng cá rỉa mồi, quăng gần bờ hay xa: không lật qua lại, đuôi không nhảy sang bên kia mõm', () => {
    const pond = LOCATIONS[0]!
    let snout = 0
    let tail = 0
    let facing = 0
    let flips = 0
    for (const l of layouts) {
      for (const bx of [l.castNearX, l.castFarX]) {
        const bait = { x: bx, y: bottomAt(l, bx) - 5 * l.k }
        for (let seed = 1; seed < 8; seed++) {
          const p = planSpeciesBite(createRng(seed), pond, SPECIES, { castAt: 1_000_000, settledAt: 1_003_000, hour: 10 })
          let prev: ShadowPose | null = null
          for (let t = p.castAt; t < p.castAt + 200_000; t += FRAME) {
            const b = biteShadow(p, t, bait, l.k)
            const f = b && keepInWater(l, b, l.k, 10)
            if (f && prev) {
              const d = step(prev, f, l.k, l.k)
              snout = Math.max(snout, d.snout)
              tail = Math.max(tail, d.tail)
              facing = Math.max(facing, d.facing)
              if (d.flipped) flips++
            }
            prev = f
          }
        }
      }
    }
    // trước khi sửa: đuôi nhảy 118 đơn vị, hướng mặt lật ±1 cả nghìn lần (keepInWater lật cá sát bờ qua lại)
    expect(flips).toBe(0)
    expect(facing).toBeLessThan(0.3)
    expect(tail).toBeLessThan(15)
    expect(snout).toBeLessThan(10) // mõm đớp mồi theo nhịp phao giật: nhanh nhưng liền
  }, 30_000)

  it('keepInWater liền mạch: mõm trượt đều sát vách bờ thì bóng được giữ trong nước cũng trượt đều, không nhảy từng bậc', () => {
    for (const l of layouts.filter((_, i) => i % 3 === 1)) {
      for (const heading of [-1, 1] as const) {
        const deep = bottomAt(l, l.castNearX) - 4 * l.k
        let prev: ShadowPose | null = null
        let worst = 0
        for (let x = l.bankX - 20 * l.k; x < l.castNearX + 60 * l.k; x += 0.25 * l.k) {
          const p = keepInWater(l, { x, y: deep, heading, alpha: 1, size: 1.15, beat: 0.5 }, l.k)
          expect(p.heading).toBe(heading)
          if (prev) worst = Math.max(worst, Math.hypot(p.x - prev.x, p.y - prev.y) / l.k + Math.abs(facingOf(p) - facingOf(prev)) * 60)
          prev = p
        }
        expect(worst).toBeLessThan(6)
      }
    }
  })
})
