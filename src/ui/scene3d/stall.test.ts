import { describe, expect, it } from 'vitest'
import { LOCATIONS } from '../../content'
import { auditScene, THEMES } from './audit'
import { sceneryModels, solidRadius } from './layout'
import { NPC_LANE_Z, npcTarget, walkPath } from './people'
import { inStallClear, stallFor, stallLayout, stallSideOf, STALL_TABLE } from './stall'
import { groundAt } from './terrain'

describe('quán nước 3D (stall.ts)', () => {
  it('mỗi địa điểm có quán ở bờ xa, về phía quán trên bản đồ hồ, sau lối đi của hàng xóm', () => {
    for (const loc of LOCATIONS.filter((l) => l.stall)) {
      const s = stallFor(loc.theme)!
      expect(s, loc.id).not.toBeNull()
      expect(Math.sign(s.cx), loc.id).toBe(stallSideOf(loc.stall!.map.x))
      for (const [x, z] of s.poles) {
        expect(groundAt(loc.theme, x, z).kind, `${loc.id} cột ${x},${z}`).toBe('land')
        expect(z, 'cột sau lối đi').toBeLessThan(NPC_LANE_Z - 0.5)
      }
    }
  })

  it('có đủ quầy, bánh mì, ngô, xô đá, bàn thấp, ly trà đá, ghế khách', () => {
    const s = stallLayout(1)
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
      const s = stallFor(theme)!
      const inside = sceneryModels(theme, 'high').filter((p) => inStallClear(s, p.x, p.z, solidRadius(p)))
      expect(inside, theme).toEqual([])
    }
  })

  it('bài kiểm tra cảnh có xét quán: cột, đồ vật, ghế, khách, lối vào ghế', () => {
    const names = auditScene('fee_pond', 'open', 'medium').items.map((i) => i.name)
    for (const k of ['stall pole #0', 'stall counter', 'stall ice bucket', 'stall low table', 'stall stool #0', 'stall customer #1', 'neighbour step-in to stall seat #0']) expect(names.some((n) => n.startsWith(k)), k).toBe(true)
  })

  it('hàng xóm ra quán đi lối sau lưng rồi rẽ thẳng vào ghế quán', () => {
    const s = stallLayout(1)
    const t = npcTarget({ kind: 'stall' }, 80, s.seats[0])
    expect(t).toMatchObject({ seated: true, atStall: true })
    const path = walkPath([7, -28.6], t.at)
    expect(path).toEqual([[7, NPC_LANE_Z], [t.at[0], NPC_LANE_Z], t.at])
  })
})
