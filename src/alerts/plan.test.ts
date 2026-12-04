import { describe, expect, it } from 'vitest'
import { roundsOf, type SpeciesBitePlan } from '../sim/bite'
import { biteAlerts } from './plan'
import { toneFor, toneLength } from './tones'

type Plan = Parameters<typeof biteAlerts>[0]
const one: Plan = { castAt: 0, nibbleStart: 10_000, strikeOpen: 14_000, strikeClose: 15_000 } as Plan
const two: Plan = { ...one, rounds: [{ nibbleStart: 10_000, strikeOpen: 14_000, strikeClose: 15_000 }, { nibbleStart: 20_000, strikeOpen: 23_000, strikeClose: 24_000 }] } as Plan

describe('lịch báo động một lần quăng', () => {
  it("hồ thường: mỗi đợt một tiếng vờn lúc cá bắt đầu rỉa và chuông lúc cửa sổ giật mở", () => {
    expect(biteAlerts(one)).toEqual([
      { at: 10_000, kind: 'nibble' },
      { at: 14_000, kind: 'window' },
    ])
    expect(biteAlerts(two, 'normal').map((a) => a.kind)).toEqual(['nibble', 'window', 'nibble', 'window'])
  })

  it("hồ 'wild' (Sông Amazon): chỉ tiếng vây cá quẫy nước lúc cá vờn; lúc cá cắn không có gì", () => {
    expect(biteAlerts(one, 'wild')).toEqual([{ at: 10_000, kind: 'splash' }])
    const a = biteAlerts(two, 'wild')
    expect(a.map((x) => x.kind)).toEqual(['splash', 'splash'])
    expect(a.some((x) => x.kind === 'window' || x.kind === 'nibble')).toBe(false)
    expect(a.map((x) => x.at)).toEqual(roundsOf(two as SpeciesBitePlan).map((r) => r.nibbleStart))
  })

  it('đàn piranha tới cũng báo (splash ở hồ wild); lượt bị rỉa sạch (lượt trống) không báo đợt cá thật nào', () => {
    const strip = { speciesId: 'piranha', start: 5000, end: 9000, cleaned: true, hookable: false, weightG: 400 }
    expect(biteAlerts({ ...one, strip, empty: true }, 'wild')).toEqual([{ at: 5000, kind: 'splash' }])
    expect(biteAlerts({ ...one, strip, empty: true }, 'normal')).toEqual([{ at: 5000, kind: 'nibble' }])
    expect(biteAlerts({ ...one, empty: true })).toEqual([])
  })
})

describe('tiếng vây cá quẫy nước (splash)', () => {
  it('tiếng ồn trắng qua bộ lọc, ba nhịp "bõm" trong chưa tới một giây', () => {
    const notes = toneFor('splash')
    expect(notes.every((n) => n.type === 'noise' && !!n.filter)).toBe(true)
    expect(new Set(notes.map((n) => n.at)).size).toBe(3)
    expect(toneLength('splash')).toBeLessThan(1)
    expect(toneLength('splash')).toBeGreaterThan(0.5)
    // tiếng báo khác vẫn là dao động có cao độ
    for (const k of ['nibble', 'window', 'thief'] as const) expect(toneFor(k).some((n) => n.type === 'noise')).toBe(false)
  })
})
