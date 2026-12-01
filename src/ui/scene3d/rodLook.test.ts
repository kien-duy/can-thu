import { describe, expect, it } from 'vitest'
import { GEAR } from '../../content'
import { POLE_LOOK, rodLook, shownRodId, TWIG_LOOK } from './rodLook'

describe('hình cây cần trong cảnh 3D', () => {
  it('cành tre có kiểu riêng (ngắn, cong, cầm một tay), mọi cần mua giữ kiểu cần tay 3m6', () => {
    expect(rodLook(GEAR.starter.freeRod)).toBe(TWIG_LOOK)
    for (const r of GEAR.rods.filter((r) => r.id !== GEAR.starter.freeRod)) expect(rodLook(r.id)).toBe(POLE_LOOK)
    expect(POLE_LOOK.piece * 3).toBeCloseTo(3.6)
    expect(TWIG_LOOK.piece * 3).toBeLessThan(POLE_LOOK.piece * 3 * 0.5)
    expect(TWIG_LOOK.bow.every((b) => b < 0)).toBe(true)
    // nắm ở gốc cành (không có cán); gốc cành nằm trong tay, cao hơn hẳn gốc cần tì đất
    expect(TWIG_LOOK.grip[1]).toBeLessThan(TWIG_LOOK.piece)
    expect(TWIG_LOOK.butt[1]).toBeGreaterThan(POLE_LOOK.butt[1] + 0.3)
  })

  it('từ lúc quăng tới hết lượt vẽ cần đã quăng (gãy cần thì túi đã lắp cần khác), chưa quăng thì cần đang lắp', () => {
    expect(shownRodId('ready', 'canh_tre', 'can_tre_36')).toBe('can_tre_36')
    expect(shownRodId('charging', undefined, 'canh_tre')).toBe('canh_tre')
    for (const p of ['sinking', 'waiting', 'fighting', 'landable', 'result']) expect(shownRodId(p, 'can_tre_36', 'canh_tre')).toBe('can_tre_36')
    expect(shownRodId('result', undefined, 'canh_tre')).toBe('canh_tre')
  })
})
