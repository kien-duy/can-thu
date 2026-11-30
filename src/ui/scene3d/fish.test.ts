import { describe, expect, it } from 'vitest'
import { SPECIES } from '../../content'
import { FISH_PARTS, fishLook, HANG_M, liftedFish, LIFT_MS } from './fish'

describe('cá vớt lên 3D (fish.ts)', () => {
  it('chọn dáng theo thân cá: rô phi, điêu hồng, diếc thân cao; chép, trắm, mè thân dài; mương nhỏ mảnh; chim trắng thân đĩa', () => {
    const shape = (id: string) => fishLook(id, 500).shape
    for (const id of ['ro_phi_den', 'dieu_hong', 'diec']) expect(shape(id), id).toBe('deep')
    for (const id of ['chep', 'tram_co', 'me_hoa']) expect(shape(id), id).toBe('long')
    expect(shape('muong')).toBe('small')
    expect(shape('chim_trang')).toBe('disc')
  })

  it('mọi loài có màu riêng (lưng, bụng, vây) và mọi vật liệu của model đều có màu', () => {
    const backs = new Set(SPECIES.map((s) => fishLook(s.id, s.typicalG).tint.back))
    expect(backs.size).toBe(SPECIES.length)
    for (const s of SPECIES) {
      const l = fishLook(s.id, s.typicalG)
      for (const c of Object.values(l.tint)) expect(c, s.id).toMatch(/^#[0-9a-f]{6}$/)
      expect(Object.keys(FISH_PARTS[l.shape]).length).toBe(3)
    }
  })

  it('cá nặng hơn thì dài hơn; cỡ hợp lý (mương ~ 20 cm, rô phi nửa ký ~ 30 cm, trắm đen 6 ký dưới 1 m)', () => {
    expect(fishLook('chep', 3000).lengthM).toBeGreaterThan(fishLook('chep', 800).lengthM)
    expect(fishLook('muong', 60).lengthM).toBeGreaterThan(0.15)
    expect(fishLook('muong', 60).lengthM).toBeLessThan(0.3)
    expect(fishLook('ro_phi_den', 450).lengthM).toBeGreaterThan(0.25)
    expect(fishLook('ro_phi_den', 450).lengthM).toBeLessThan(0.4)
    expect(fishLook('tram_den', 6000).lengthM).toBeLessThan(1)
  })

  it('nhấc cá: bắt đầu ở chỗ cá cuối trận, xong thì treo dưới ngọn cần HANG_M, quẫy mạnh lúc đầu', () => {
    const from = [0.4, 0, -2] as const
    const tip = [0.35, 2.4, -0.8] as const
    expect(liftedFish(from, tip, 0).mouth).toEqual([0.4, 0, -2])
    const done = liftedFish(from, tip, LIFT_MS)
    expect(done.u).toBe(1)
    expect(done.mouth[1]).toBeCloseTo(tip[1] - HANG_M, 5)
    expect(done.mouth[2]).toBeCloseTo(tip[2], 5)
    expect(liftedFish(from, tip, 0).flop).toBe(1)
    for (let t = 0; t < 6000; t += 137) {
      const p = liftedFish(from, tip, t)
      expect(p.flop).toBeGreaterThanOrEqual(0.25)
      expect(p.flop).toBeLessThanOrEqual(1)
    }
  })
})
