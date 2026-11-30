import { describe, expect, it } from 'vitest'
import { LOCATIONS } from '../../content'
import { CAST_FLIGHT_MS, castFlight, FIGHT_FISH_M, fightFish, fightHeading, seatLook } from './cast'

describe('quăng câu 3D (cast.ts)', () => {
  it('góc ngồi câu nhìn vào giữa tầm quăng của địa điểm, không theo phao', () => {
    expect(seatLook([5, 9])[2]).toBe(-7)
    for (const l of LOCATIONS) {
      const z = -seatLook(l.castDistanceM)[2]
      expect(z, l.id).toBeGreaterThan(l.castDistanceM[0])
      expect(z, l.id).toBeLessThan(l.castDistanceM[1])
    }
  })

  it('phao bay từ ngọn cần, vồng lên cao hơn cả hai đầu, rồi rơi đúng chỗ', () => {
    const tip = [0.4, 2.4, -0.8] as const
    const land = [0.2, 0, -9] as const
    expect(castFlight(tip, land, 0).pos).toEqual([...tip])
    const mid = castFlight(tip, land, CAST_FLIGHT_MS / 2)
    expect(mid.airborne).toBe(true)
    expect(mid.pos[1]).toBeGreaterThan(tip[1])
    // đi về phía hồ suốt đường bay
    let z: number = tip[2]
    for (let ms = 50; ms < CAST_FLIGHT_MS; ms += 50) {
      const p = castFlight(tip, land, ms).pos
      expect(p[2]).toBeLessThan(z)
      z = p[2]
    }
    const end = castFlight(tip, land, CAST_FLIGHT_MS)
    expect(end.airborne).toBe(false)
    expect(end.pos).toEqual([...land])
  })

  it('quăng xa thì vồng cao hơn quăng gần', () => {
    const tip = [0.4, 2.4, -0.8] as const
    const near = castFlight(tip, [0.2, 0, -5], CAST_FLIGHT_MS / 2).pos[1]
    const far = castFlight(tip, [0.2, 0, -9], CAST_FLIGHT_MS / 2).pos[1]
    expect(far).toBeGreaterThan(near)
  })
})

describe('bóng cá lúc kéo (cast.ts)', () => {
  it('đầu cá quay theo hướng chạy: ngang sang trái/phải, vùng chạy ra hồ, bị dắt về bờ', () => {
    expect(Math.sin(fightHeading(-1, false))).toBeLessThan(0)
    expect(Math.sin(fightHeading(1, false))).toBeGreaterThan(0)
    expect(Math.cos(fightHeading(0, true))).toBeLessThan(0)
    expect(Math.cos(fightHeading(0, false))).toBeGreaterThan(0)
  })

  it('thân nằm sau miệng, bọt sau đuôi; cùng một cỡ cho mọi con (không lộ cân nặng)', () => {
    const mouth = [0, 0, -6] as const
    const h = fightHeading(0, false) // quay về bờ: thân ra phía hồ
    const f = fightFish(mouth, h, false, 1)
    expect(f.body[2]).toBeCloseTo(-6 - FIGHT_FISH_M * 0.5)
    for (const b of f.foam) expect(b.pos[2]).toBeLessThan(f.body[2])
    // vùng chạy: vệt bọt dài hơn
    expect(fightFish(mouth, fightHeading(0, true), true, 1).foam.length).toBeGreaterThan(f.foam.length)
  })
})
