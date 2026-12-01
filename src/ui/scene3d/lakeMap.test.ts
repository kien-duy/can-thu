import { describe, expect, it } from 'vitest'
import { LOCATIONS } from '../../content'
import { fromMap, MAP_H, MAP_W, mapArt, mapIsWater, mapLaneDistance, seatMapPoint, shoreClamp, stallMapPoint, toMap } from './lakeMap'
import { lakeGroundAt, lakeOf, seatPose, toLake } from './terrain'

describe('sơ đồ hồ vẽ từ hình hồ của cảnh 3D (lakeMap.ts)', () => {
  it('chiếu đi chiếu về khớp nhau, giữ đúng tỉ lệ hai trục', () => {
    for (const l of LOCATIONS) {
      const p = toMap(l.theme, 3, -7)
      const [x, z] = fromMap(l.theme, p)
      expect(x).toBeCloseTo(3, 9)
      expect(z).toBeCloseTo(-7, 9)
      const a = toMap(l.theme, 0, 0)
      const b = toMap(l.theme, 10, 10)
      expect(b.x - a.x).toBeCloseTo(b.y - a.y, 9)
    }
  })

  it('mỗi chỗ ngồi, quán nước nằm trong khung sơ đồ, trên bờ, đúng chỗ của nó trong cảnh 3D', () => {
    for (const l of LOCATIONS) {
      for (const s of l.seats ?? []) {
        const p = seatMapPoint(l.theme, s.kind)
        expect(p.x, `${l.id}/${s.id}`).toBeGreaterThan(3)
        expect(p.x).toBeLessThan(MAP_W - 3)
        expect(p.y).toBeGreaterThan(3)
        expect(p.y).toBeLessThan(MAP_H - 3)
        expect(mapIsWater(l.theme, p), `${l.id}/${s.id}`).toBe(false)
        // chỗ người câu ngồi trong cảnh 3D (hệ nhìn (0,04; 1,5)) ở ngay đó trên sơ đồ
        const [x, z] = toLake(seatPose(l.theme, s.kind), 0.04, 1.5)
        const q = toMap(l.theme, x, z)
        expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(1)
      }
      if (l.stall) {
        const p = stallMapPoint(l.theme)!
        expect(p.x > 0 && p.x < MAP_W && p.y > 0 && p.y < MAP_H, l.id).toBe(true)
      }
      // các chỗ ngồi tách nhau trên sơ đồ (ghim không chồng lên nhau)
      const pts = (l.seats ?? []).map((s) => seatMapPoint(l.theme, s.kind))
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i]!.x - pts[j]!.x, pts[i]!.y - pts[j]!.y)).toBeGreaterThan(8)
    }
  })

  it('góc sâu cuối hồ trên sơ đồ là ở bờ bắc (cuối hồ), bờ đập ở bờ nam: đúng như ngồi trong 3D', () => {
    const deep = seatMapPoint('fee_pond', 'deep')
    const dam = seatMapPoint('fee_pond', 'open')
    expect(deep.y).toBeLessThan(dam.y - 20)
  })

  it('bấm xuống nước thì ra lối đi quanh hồ; bấm trên bờ thì giữ nguyên', () => {
    for (const l of LOCATIONS) {
      const g = lakeOf(l.theme)
      const mid = toMap(l.theme, ...lakeAnchorsMid(l.theme))
      expect(mapIsWater(l.theme, mid), l.id).toBe(true)
      const c = shoreClamp(l.theme, mid)
      expect(mapIsWater(l.theme, c), l.id).toBe(false)
      expect(mapLaneDistance(l.theme, c), l.id).toBeLessThan(0.3)
      const on = g.lanes[0]!.pts.map(([x, z]) => toMap(l.theme, x, z)).find((p) => p.x > 10 && p.x < 90 && p.y > 10 && p.y < 60)!
      const land = { x: on.x, y: on.y }
      expect(shoreClamp(l.theme, land)).toEqual(land)
    }
  })

  it('có đủ nét vẽ: đất, mép nước, lối đi, cây; cống, chỗ sâu ở hồ có chỗ đó', () => {
    for (const l of LOCATIONS) {
      const a = mapArt(l.theme)
      expect(a.lands.length).toBeGreaterThanOrEqual(3)
      expect(a.shore.length).toBeGreaterThan(0)
      expect(a.lanes.length).toBeGreaterThan(0)
      expect(a.trees.length, l.id).toBeGreaterThan(10)
      expect(!!a.inflow).toBe((l.seats ?? []).some((s) => s.kind === 'inlet'))
      expect(!!a.deep).toBe((l.seats ?? []).some((s) => s.kind === 'deep'))
    }
  })
})

/** Giữa hồ trước mặt chỗ ngồi mặc định. */
function lakeAnchorsMid(theme: Parameters<typeof lakeOf>[0]): [number, number] {
  for (let z = -6; z > -40; z -= 0.5) if (lakeGroundAt(theme, 0, z).kind === 'land') return [0, (z + 1) / 2]
  return [0, -10]
}
