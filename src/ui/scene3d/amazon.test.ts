/**
 * Sông Amazon trong cảnh 3D: làn gỗ trôi, cá sấu bơi trước mặt mọi chỗ ngồi là nước; thú ra bờ bên kia đứng trên đất;
 * dây leo không rủ vào hành lang dây và phao; bến gỗ không lấn hành lang, không chắn đường cá sấu trộm cá.
 */
import { describe, expect, it } from 'vitest'
import { DRINK_BACK, FOREST_BACK, LANE_NEAR, swimmingCaimans } from '../../game/riverLife'
import { CORRIDOR, ICE_BOX, JETTY, jungleExtras } from './layout'
import { groundAt, lakeAnchors, NEAR_EDGE_Z, seatKindsOf, seatPose, toView, visitorAnchor } from './terrain'
import { boxSpot, thiefStart } from './thieves'

describe('Sông Amazon 3D', () => {
  for (const seat of seatKindsOf('amazon'))
    it(`${seat}: trước mặt là sông đủ rộng cho gỗ trôi, cá sấu bơi; bờ bên kia có chỗ cho thú ra uống nước`, () => {
      const a = lakeAnchors('amazon', seat)
      const zFar = NEAR_EDGE_Z - a.across + 3
      expect(zFar, 'làn xa nhất vẫn xa hơn làn gần nhất').toBeLessThan(LANE_NEAR - 2)
      for (const c of swimmingCaimans(0, 3, zFar))
        for (let x = -8; x <= 8; x += 2) expect(groundAt('amazon', x, c.z, seat).kind, `cá sấu ${x},${c.z.toFixed(1)}`).toBe('water')
      const anchor = visitorAnchor('amazon', seat)
      for (let x = -8; x <= 8; x += 1) {
        const edge = anchor.farEdge(x)
        expect(edge).toBeGreaterThan(-60)
        for (const back of [DRINK_BACK + 0.3, FOREST_BACK + 0.3]) expect(groundAt('amazon', x, edge - back, seat).kind, `thú ${x}`).toBe('land')
      }
    })

  it('dây leo không rủ vào hành lang dây và phao của chỗ nào, máy yếu ít dây hơn', () => {
    const hi = jungleExtras('amazon', 'high')
    const lo = jungleExtras('amazon', 'low')
    expect(hi.vines.length).toBeGreaterThan(40)
    expect(lo.vines.length).toBeLessThan(hi.vines.length)
    expect(hi.roots.length).toBeGreaterThan(10)
    expect(jungleExtras('amazon', 'high')).toEqual(hi)
    expect(jungleExtras('river', 'high')).toEqual({ vines: [], roots: [] })
    for (const seat of seatKindsOf('amazon')) {
      const pose = seatPose('amazon', seat)
      for (const v of hi.vines) {
        const [x, z] = toView(pose, v.x, v.z)
        const inCorridor = Math.abs(x - CORRIDOR.x) < CORRIDOR.half && z < CORRIDOR.zNear && z > CORRIDOR.zFar
        expect(inCorridor, `${seat} ${x.toFixed(1)},${z.toFixed(1)}`).toBe(false)
        expect(v.top - v.len).toBeGreaterThan(0.2)
      }
    }
  })

  it('bến gỗ: ngoài hành lang dây, chứa thùng cá, chừa đường cá sấu bò lên', () => {
    expect(JETTY.zFront).toBeGreaterThanOrEqual(CORRIDOR.zNear)
    expect(JETTY.x1).toBeGreaterThanOrEqual(ICE_BOX.x + ICE_BOX.w / 2)
    for (let i = 0; i < 3; i++) {
      const s = thiefStart('ca_sau', 'amazon', 'open', i)
      const [bx] = boxSpot('ca_sau', i)
      expect(Math.min(s[0], bx)).toBeGreaterThan(JETTY.x1)
    }
  })
})
