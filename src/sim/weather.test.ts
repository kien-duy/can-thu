import { describe, expect, it } from 'vitest'
import { LOCATIONS } from '../content'
import type { WeatherKind } from '../data/types'
import { airTempAt, isNightHour, skyAt, weatherFor } from './world'

const KINDS: WeatherKind[] = ['sunny', 'cloudy', 'rain', 'storm', 'fog']

describe('trời theo giờ', () => {
  it('đêm là 19h–5h, cùng mốc với cảnh (skyPhase)', () => {
    expect([0, 3, 4, 19, 20, 23].every(isNightHour)).toBe(true)
    expect([5, 7, 12, 17, 18].some(isNightHour)).toBe(false)
    expect(isNightHour(20.25)).toBe(true)
    expect(isNightHour(4.99)).toBe(true)
  })

  it('ngày nắng thì ban đêm hiện "trời quang", ban ngày vẫn là nắng', () => {
    expect(skyAt('sunny', 20)).toBe('clear')
    expect(skyAt('sunny', 2)).toBe('clear')
    expect(skyAt('sunny', 12)).toBe('sunny')
    expect(skyAt('sunny', 18)).toBe('sunny')
  })

  it('mây, mưa, giông, sương mù thì đêm cũng giữ nguyên', () => {
    for (const k of KINDS.filter((k) => k !== 'sunny')) {
      expect(skyAt(k, 20)).toBe(k)
      expect(skyAt(k, 12)).toBe(k)
    }
  })
})

describe('nhiệt độ không khí theo giờ', () => {
  it('nóng nhất lúc 14h bằng đúng tempC của ngày, mát nhất lúc 5h', () => {
    for (const kind of KINDS) {
      const w = { kind, tempC: 32 }
      const all = Array.from({ length: 24 }, (_, h) => airTempAt(w, h))
      expect(airTempAt(w, 14)).toBe(32)
      expect(Math.max(...all)).toBe(32)
      expect(Math.min(...all)).toBe(airTempAt(w, 5))
      expect(airTempAt(w, 5)).toBeLessThan(32)
    }
  })

  it('ngày nắng 32°C: 20h tối mát hơn trưa vài độ, đêm khuya mát hơn nữa', () => {
    const w = { kind: 'sunny' as const, tempC: 32 }
    expect(airTempAt(w, 5)).toBe(24)
    expect(airTempAt(w, 20)).toBeLessThan(30)
    expect(airTempAt(w, 20)).toBeGreaterThan(airTempAt(w, 2))
    expect(airTempAt(w, 2)).toBeGreaterThan(airTempAt(w, 5))
  })

  it('tăng dần từ sáng tới trưa, giảm dần từ chiều tới sáng hôm sau, không nhảy', () => {
    const w = { kind: 'sunny' as const, tempC: 30 }
    for (let h = 5; h < 14; h += 0.5) expect(airTempAt(w, h + 0.5)).toBeGreaterThanOrEqual(airTempAt(w, h))
    for (let h = 14; h < 29; h += 0.5) expect(airTempAt(w, (h + 0.5) % 24)).toBeLessThanOrEqual(airTempAt(w, h % 24))
    for (let h = 0; h < 24; h += 0.25) expect(Math.abs(airTempAt(w, h + 0.25) - airTempAt(w, h))).toBeLessThanOrEqual(1)
  })

  it('mưa chênh ngày đêm ít hơn nắng', () => {
    const spread = (kind: WeatherKind) => airTempAt({ kind, tempC: 28 }, 14) - airTempAt({ kind, tempC: 28 }, 5)
    expect(spread('rain')).toBeLessThan(spread('sunny'))
  })

  it('không đổi thời tiết sim dùng: weatherFor vẫn tất định theo ngày, không theo giờ', () => {
    const loc = LOCATIONS[0]!
    const morning = Date.UTC(2026, 10, 30, 1, 0) // 8h giờ VN
    const evening = Date.UTC(2026, 10, 30, 13, 14) // 20:14 giờ VN
    expect(weatherFor(evening, loc, 'Asia/Ho_Chi_Minh')).toEqual(weatherFor(morning, loc, 'Asia/Ho_Chi_Minh'))
  })
})
