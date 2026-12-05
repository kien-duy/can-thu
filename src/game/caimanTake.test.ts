import { describe, expect, it } from 'vitest'
import type { Strip } from '../sim/piranha'
import { caimanTakePose, TAKE_LOOK } from './caimanTake'

const strip: Strip = { by: 'caiman', speciesId: 'caiman', start: 10_000, end: 11_200, cleaned: true, hookable: false, weightG: 0 }

describe('cảnh cá sấu đớp mồi cá sống', () => {
  it('chỉ có với strip của cá sấu, trong khoảng lao tới → lặn đi', () => {
    expect(caimanTakePose(undefined, 10_500)).toBeUndefined()
    expect(caimanTakePose({ ...strip, by: undefined, speciesId: 'piranha' }, 10_500)).toBeUndefined()
    expect(caimanTakePose(strip, strip.start - TAKE_LOOK.approachMs - 1)).toBeUndefined()
    expect(caimanTakePose(strip, strip.end + TAKE_LOOK.diveMs + 1)).toBeUndefined()
    expect(caimanTakePose(strip, strip.start - 400)?.stage).toBe('approach')
    expect(caimanTakePose(strip, strip.start + 100)?.stage).toBe('grab')
    expect(caimanTakePose(strip, strip.end + 100)?.stage).toBe('dive')
  })

  it('lao tới từ sâu và xa lên tới mồi, há mõm dần; đớp xong ngậm cá mồi, lặn đi chìm hẳn', () => {
    const a0 = caimanTakePose(strip, strip.start - TAKE_LOOK.approachMs)!
    const a1 = caimanTakePose(strip, strip.start - 1)!
    expect(a0.depth).toBeCloseTo(1)
    expect(a0.away).toBeCloseTo(1)
    expect(a0.jaw).toBe(0)
    expect(a1.depth).toBeLessThan(0.01)
    expect(a1.jaw).toBeGreaterThan(0.99)
    expect(caimanTakePose(strip, strip.start)!.carry).toBe(false)
    const shut = caimanTakePose(strip, strip.start + (strip.end - strip.start) * 0.5)!
    expect(shut.jaw).toBe(0)
    expect(shut.carry).toBe(true)
    expect(shut.depth).toBe(0)
    const gone = caimanTakePose(strip, strip.end + TAKE_LOOK.diveMs)!
    expect(gone.depth).toBeCloseTo(1)
    expect(gone.carry).toBe(true)
  })

  it('giảm chuyển động: không lao tới, không lắc đầu, không bơi ra xa', () => {
    expect(caimanTakePose(strip, strip.start - 100, true)).toBeUndefined()
    for (let t = strip.start; t <= strip.end + TAKE_LOOK.diveMs; t += 50) {
      const p = caimanTakePose(strip, t, true)!
      expect(p.shake).toBe(0)
      expect(p.away).toBe(0)
    }
  })
})
