import { describe, expect, it } from 'vitest'
import { LOCATIONS } from '../../content'
import { auditScene, THEMES } from './audit'
import { sceneryModels, solidRadius } from './layout'
import { inStallClear, stallFor, stallLayout, STALL_TABLE } from './stall'
import { lakeGroundAt, lakeOf, polylineDistance, toView } from './terrain'
import { npcTarget, walkPath } from './walkways'

describe('quán nước 3D (stall.ts)', () => {
  it('mỗi địa điểm có quán trên bờ, sau lối đi của hàng xóm, quay mặt ra hồ', () => {
    for (const loc of LOCATIONS.filter((l) => l.stall)) {
      const s = stallFor(loc.theme)!
      expect(s, loc.id).not.toBeNull()
      const lane = lakeOf(loc.theme).lanes
      for (const [x, z] of s.poles) {
        expect(lakeGroundAt(loc.theme, x, z).kind, `${loc.id} cột ${x},${z}`).toBe('land')
        expect(Math.min(...lane.map((l) => polylineDistance(l.pts, l.closed, x, z))), 'cột cách lối đi').toBeGreaterThan(0.5)
        // cột ở sau lối đi: lối đi nằm giữa quán và mặt hồ
        expect(toView(s.pose, x, z)[1]).toBeLessThan(2)
      }
      // trước mặt quán (z cục bộ +) là phía hồ
      const [fx, fz] = [s.cx + Math.sin(s.pose.ry) * 9, s.cz + Math.cos(s.pose.ry) * 9]
      expect(lakeGroundAt(loc.theme, fx, fz).kind, `${loc.id} trước quán`).toBe('water')
    }
  })

  it('có đủ quầy, bánh mì, ngô, xô đá, bàn thấp, ly trà đá, ghế khách', () => {
    const s = stallLayout()
    const ms = new Set(s.props.map((p) => p.m))
    for (const m of ['display_bread', 'baguette', 'corn', 'bucket', 'table', 'glass'] as const) expect(ms.has(m), m).toBe(true)
    expect(s.seats.length).toBeGreaterThanOrEqual(2)
    // ghế khách hai bên bàn thấp, người ngồi quay mặt vào bàn
    for (const seat of s.seats) {
      const dx = s.cx + STALL_TABLE.x - seat.heel[0]
      expect(Math.sign(Math.sin(seat.ry))).toBe(Math.sign(dx))
    }
  })

  it('không cây, bụi, gốc cây nào trong vùng quán', () => {
    for (const theme of THEMES) {
      const s = stallFor(theme)
      if (!s) continue // nơi không có quán (Sông Amazon)
      const inside = sceneryModels(theme, 'high').filter((p) => inStallClear(s, p.x, p.z, solidRadius(p)))
      expect(inside, theme).toEqual([])
    }
  })

  it('bài kiểm tra cảnh có xét quán: cột, đồ vật, ghế, khách, lối vào ghế', () => {
    const names = auditScene('fee_pond', 'open', 'medium').items.map((i) => i.name)
    for (const k of ['stall pole #0', 'stall counter', 'stall ice bucket', 'stall low table', 'stall stool #0', 'stall customer #1']) expect(names.some((n) => n.startsWith(k)), k).toBe(true)
    // lối rẽ vào hai ghế khách
    const heels = stallFor('fee_pond')!.seats.map((s) => `${s.heel[0].toFixed(3)},${s.heel[1].toFixed(3)}`)
    for (const h of heels) expect(names.some((n) => n.startsWith(`neighbour step-in to ${h}`)), h).toBe(true)
  })

  it('hàng xóm ra quán: tới trước quán đúng chỗ ghế rồi bước thẳng vào, không xuyên bàn', () => {
    const s = stallFor('fee_pond')!
    const t = npcTarget('fee_pond', { kind: 'stall' }, s.seats[0])
    expect(t).toMatchObject({ seated: true, atStall: true })
    const path = walkPath('fee_pond', [0, 4], t.at)
    expect(path.at(-1)).toEqual(t.at)
    const door = toView(s.pose, ...(path.at(-2) as [number, number]))
    const heel = toView(s.pose, ...(t.at as [number, number]))
    expect(door[0]).toBeCloseTo(heel[0] < 0 ? -1.4 : 1.4, 5)
    expect(door[1]).toBeGreaterThan(2)
  })
})
